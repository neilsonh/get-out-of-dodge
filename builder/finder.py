import os
from pathlib import Path

MODEL = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"
MODELS = Path(__file__).parent.parent / ".venv" / "models"
BUILDING = 2
GREEN = 8
SKY = 10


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

    def kinds(self, picture):
        torch = self.torch
        given = self.ready(images=picture, return_tensors="pt")["pixel_values"].to(self.device, self.number)
        with torch.no_grad():
            scores = self.model(pixel_values=given).logits.float()
            whole = torch.nn.functional.interpolate(scores, size=(picture.height, picture.width), mode="bilinear")
        return whole.argmax(1)[0].cpu().numpy()
