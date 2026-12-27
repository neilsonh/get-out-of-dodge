from distant import RIM, packed, shelves


def test_walls_never_overlap_on_the_sheet():
    sizes = [(30, 20), (50, 10), (20, 40), (64, 12), (10, 10)]
    small, spots = sizes, shelves(sizes, 100)
    boxes = [(x - RIM, y - RIM, x + w + RIM, y + h + RIM) for (w, h), (x, y) in zip(small, spots)]
    for i, a in enumerate(boxes):
        assert a[0] >= 0 and a[1] >= 0 and a[2] <= 100 and a[3] <= 100
        for b in boxes[i + 1 :]:
            assert a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1]


def test_more_walls_get_smaller_pictures():
    few, _ = packed([(400, 400)] * 4, 256)
    many, _ = packed([(400, 400)] * 40, 256)
    assert many[0][0] < few[0][0]
