import numpy as np
import pytest

import machine
from clean import MOST_AT_ONCE, Eraser


@pytest.fixture(autouse=True)
def twelve(monkeypatch):
    monkeypatch.setattr(machine.os, "cpu_count", lambda: 12)


def told(monkeypatch, gigabytes):
    monkeypatch.setenv("DODGE_MEMORY", str(gigabytes))


def test_a_small_machine_gets_fewer_hands_and_never_none(monkeypatch):
    counts = []
    for size in (4, 8, 16, 24, 64):
        told(monkeypatch, size)
        counts.append(machine.team(8, 1.06, 3.5))
    assert counts == sorted(counts)
    assert counts[0] == 1 and counts[-1] == 8


def test_the_hands_fit_in_what_the_game_and_the_system_leave(monkeypatch):
    for size in (13, 16, 20, 32):
        told(monkeypatch, size)
        assert machine.team(50, 0.5, 1) * 0.5 + 1 <= size - machine.ELSEWHERE


def test_few_cores_mean_few_hands(monkeypatch):
    told(monkeypatch, 64)
    monkeypatch.setattr(machine.os, "cpu_count", lambda: 4)
    assert machine.team(8, 0.1) == 2


def test_the_machine_knows_its_own_memory(monkeypatch):
    monkeypatch.delenv("DODGE_MEMORY", raising=False)
    assert 1 < machine.memory() < 5000


def test_only_a_mac_has_a_chip_for_the_models(monkeypatch):
    monkeypatch.delenv("DODGE_CHIP", raising=False)
    monkeypatch.setattr(machine.sys, "platform", "win32")
    assert machine.plain()
    monkeypatch.setattr(machine.sys, "platform", "darwin")
    assert not machine.plain()
    monkeypatch.setenv("DODGE_CHIP", "cpu")
    assert machine.plain()


def test_a_large_patch_is_filled_small_and_the_rest_of_the_wall_is_untouched(monkeypatch):
    import torch

    monkeypatch.setenv("DODGE_CHIP", "cpu")
    sizes = []

    def model(given, mask):
        sizes.append(mask.numel())
        return given * (1 - mask) + mask * 0.5

    eraser = Eraser.__new__(Eraser)
    eraser.torch, eraser.device, eraser.model = torch, "cpu", model
    colors = np.random.default_rng(1).integers(0, 255, (1024, 2048, 3), "u1")
    hidden = np.zeros((1024, 2048), bool)
    hidden[300:500, 400:900] = True
    filled = eraser.fill(colors, hidden)
    assert sizes and max(sizes) <= MOST_AT_ONCE
    assert np.array_equal(filled[~hidden], colors[~hidden])
    assert abs(filled[350:450, 500:800].astype(int) - 127).max() <= 2
