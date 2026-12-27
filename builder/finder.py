import os
from pathlib import Path

import numpy as np

MODEL = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"
MODELS = Path(__file__).parent.parent / ".venv" / "models"
TALL, BROAD = 384, 512
BUILDING = 2
GREEN = 8
SKY = 10
TOGETHER = 4


def merged(head):
    import torch

    stages, wide = len(head.linear_projections), head.linear_fuse.weight.shape[0]
    fuse, norm = head.linear_fuse.weight[:, :, 0, 0].float(), head.batch_norm
    gain = norm.weight.float() / torch.sqrt(norm.running_var.float() + norm.eps)
    kernels, base = [], norm.bias.float() - norm.running_mean.float() * gain
    for stage, layer in enumerate(head.linear_projections):
        part = fuse[:, (stages - 1 - stage) * wide : (stages - stage) * wide] * gain[:, None]
        kernels.append((part @ layer.proj.weight.float())[:, :, None, None].to(fuse.device, head.linear_fuse.weight.dtype))
        base = base + part @ layer.proj.bias.float()
    base = base[None, :, None, None].to(head.linear_fuse.weight.dtype)

    def forward(states, **_):
        size, total = states[0].shape[2:], base
        for state, kernel in zip(states, kernels):
            part = torch.nn.functional.conv2d(state, kernel)
            total = total + torch.nn.functional.interpolate(part, size=size, mode="bilinear", align_corners=False)
        return head.classifier(torch.relu(total))

    return forward


class Finder:
    def __init__(self, device=None):
        os.environ.setdefault("HF_HOME", str(MODELS))
        import torch
        from transformers import AutoImageProcessor, SegformerForSemanticSegmentation

        self.torch = torch
        self.device = device or ("mps" if torch.backends.mps.is_available() else "cpu")
        self.number = torch.float16 if self.device == "mps" else torch.float32
        self.ready = AutoImageProcessor.from_pretrained(MODEL)
        self.model = SegformerForSemanticSegmentation.from_pretrained(MODEL).to(self.device).eval().to(self.number)
        with torch.no_grad():
            self.model.decode_head.forward = merged(self.model.decode_head)
        self.middle, self.spread = (torch.tensor(values, device=self.device, dtype=self.number).view(1, 3, 1, 1) for values in (self.ready.image_mean, self.ready.image_std))

    def read(self, pictures):
        torch = self.torch
        with torch.no_grad():
            given = torch.from_numpy(np.stack(pictures)).to(self.device).permute(0, 3, 1, 2).to(self.number) / 255
            scores = self.model(pixel_values=(given - self.middle) / self.spread).logits.float()
            whole = torch.nn.functional.interpolate(scores, size=(TALL, BROAD), mode="bilinear")
            return whole.argmax(1).to(torch.uint8).cpu().numpy()

    def labels(self, pictures):
        full = [*pictures, *[np.zeros((TALL, BROAD, 3), "uint8")] * (-len(pictures) % TOGETHER)]
        return [kinds for at in range(0, len(full), TOGETHER) for kinds in self.read(full[at : at + TOGETHER])][: len(pictures)]
