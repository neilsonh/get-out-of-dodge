import os
from pathlib import Path

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
MODELS = Path(__file__).parent.parent / ".venv" / "models"
STEP = 4


class Depth:
    def __init__(self, device=None):
        os.environ.setdefault("HF_HOME", str(MODELS))
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation

        self.torch = torch
        self.device = device or ("mps" if torch.backends.mps.is_available() else "cpu")
        self.ready = AutoImageProcessor.from_pretrained(MODEL)
        self.model = AutoModelForDepthEstimation.from_pretrained(MODEL).to(self.device).eval()

    def near(self, picture):
        torch = self.torch
        ready = self.ready(images=picture, return_tensors="pt")
        size = (picture.height // STEP, picture.width // STEP)
        with torch.no_grad():
            found = self.model(**{key: value.to(self.device) for key, value in ready.items()}).predicted_depth
            return torch.nn.functional.interpolate(found[None], size=size, mode="bilinear")[0, 0].cpu().numpy()
