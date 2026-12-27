import os
from pathlib import Path

MODEL = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"
MODELS = Path(__file__).parent.parent / ".venv" / "models"
SIDE = 512
BUILDING = 2
GREEN = 8
SKY = 10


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
    def __init__(self):
        os.environ.setdefault("HF_HOME", str(MODELS))
        import torch
        from transformers import AutoImageProcessor, SegformerForSemanticSegmentation

        self.torch = torch
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        self.number = torch.float16 if self.device == "mps" else torch.float32
        self.ready = AutoImageProcessor.from_pretrained(MODEL)
        self.model = SegformerForSemanticSegmentation.from_pretrained(MODEL).to(self.device).eval().to(self.number)
        with torch.no_grad():
            self.model.decode_head.forward = merged(self.model.decode_head)
        self.middle, self.spread = (torch.tensor(values, device=self.device, dtype=self.number).view(1, 3, 1, 1) for values in (self.ready.image_mean, self.ready.image_std))

    def kinds(self, picture):
        torch = self.torch
        given = self.ready(images=picture, return_tensors="pt")["pixel_values"]
        with torch.no_grad():
            given = given.to(self.device, self.number)
            scores = self.model(pixel_values=given).logits.float()
            whole = torch.nn.functional.interpolate(scores, size=(picture.height, picture.width), mode="bilinear")
            return whole.argmax(1)[0].cpu().numpy()

    def label(self, picture):
        torch = self.torch
        with torch.no_grad():
            given = torch.from_numpy(picture).to(self.device).permute(2, 0, 1)[None].to(self.number) / 255
            scores = self.model(pixel_values=(given - self.middle) / self.spread).logits.float()
            whole = torch.nn.functional.interpolate(scores, size=picture.shape[:2], mode="bilinear")
            return whole.argmax(1)[0].to(torch.uint8).cpu().numpy()
