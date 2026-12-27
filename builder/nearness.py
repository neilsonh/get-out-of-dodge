import os
from pathlib import Path

import numpy as np
from PIL import Image

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
MODELS = Path(__file__).parent.parent / ".venv" / "models"
WIDE = 518
TALLS = (42, 56, 70, 98, 140, 196, 280, 392, 518)


def level(picture):
    return min(TALLS, key=lambda tall: abs(np.log(tall / WIDE * picture.width / picture.height)))


class Depth:
    def __init__(self, device=None):
        os.environ.setdefault("HF_HOME", str(MODELS))
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation

        self.torch = torch
        self.device = device or ("mps" if torch.backends.mps.is_available() else "cpu")
        ready = AutoImageProcessor.from_pretrained(MODEL)
        self.model = AutoModelForDepthEstimation.from_pretrained(MODEL).to(self.device).eval()
        self.middle, self.spread = (torch.tensor(values, device=self.device).view(1, 3, 1, 1) for values in (ready.image_mean, ready.image_std))

    def near(self, picture):
        torch = self.torch
        with torch.no_grad():
            given = torch.from_numpy(np.array(picture.resize((WIDE, level(picture)), Image.BICUBIC))).to(self.device).permute(2, 0, 1)[None].float() / 255
            return self.model(pixel_values=(given - self.middle) / self.spread).predicted_depth[0].cpu().numpy()
