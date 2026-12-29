from ready import attempt


def test_a_part_that_opens_is_ok():
    assert attempt("json").startswith("ok ")


def test_a_part_that_does_not_open_says_why_on_one_line():
    def broken(name):
        raise OSError(f"[WinError 126]\n{name} not found")

    said = attempt("torch", broken)
    assert said.startswith("failed ") and said.endswith("OSError: [WinError 126] torch not found")
