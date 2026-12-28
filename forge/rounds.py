from shapes import lathe


def pistol(x, y, z, brass, copper):
    case = lathe('case', [(x - 14, 4.4), (x - 13.4, 5), (x - 12.4, 5), (x - 12, 4.2), (x - 11, 4.2), (x - 10.4, 4.95), (x + 5, 4.8)], brass, y=y, z=z, sides=18)
    tip = lathe('tip', [(x + 4, 4.5), (x + 8, 4.3), (x + 12, 3.2), (x + 14.6, 1)], copper, y=y, z=z, sides=16)
    return [case, tip]


def rifle(x, y, z, brass, copper, sides=16):
    case = lathe('case', [(x - 36, 5.2), (x - 35.4, 6), (x - 34.4, 6), (x - 34, 4.9), (x - 32.8, 4.9), (x - 32, 5.95), (x + 2, 5.7), (x + 7, 4.4), (x + 15, 4.3)], brass, y=y, z=z, sides=sides)
    tip = lathe('tip', [(x + 14, 3.9), (x + 22, 3.7), (x + 29, 2.4), (x + 34, 0.6)], copper, y=y, z=z, sides=sides - 2)
    return [case, tip]


def fifty(x, y, z, brass, copper):
    case = lathe('case', [(x - 50, 8.6), (x - 49, 9.6), (x - 47, 9.6), (x - 46.4, 8), (x - 44.6, 8), (x - 43.4, 9.5), (x + 14, 8.8), (x + 22, 6.6), (x + 34, 6.5)], brass, y=y, z=z, sides=20)
    tip = lathe('tip', [(x + 33, 6), (x + 44, 5.6), (x + 54, 3.4), (x + 60, 0.8)], copper, y=y, z=z, sides=18)
    return [case, tip]


def twelve(x, y, z, brass, red):
    base = lathe('base', [(x - 33, 9.6), (x - 32.4, 11), (x - 31, 11), (x - 30.6, 10.3), (x - 18, 10.2)], brass, y=y, z=z, sides=22)
    hull = lathe('hull', [(x - 18.4, 10), (x + 27, 10), (x + 29.4, 9), (x + 29.6, 6), (x + 27.6, 1)], red, y=y, z=z, sides=22)
    return [base, hull]


def light(x, y, z, brass, copper, sides=16):
    case = lathe('case', [(x - 28, 4.2), (x - 27.4, 4.8), (x - 26.2, 4.8), (x - 25.8, 4), (x - 24.8, 4), (x - 24.2, 4.75), (x + 6, 4.5), (x + 10, 3.2), (x + 15, 3.15)], brass, y=y, z=z, sides=sides)
    tip = lathe('tip', [(x + 14.6, 2.85), (x + 19, 2.7), (x + 24, 1.7), (x + 28.4, 0.4)], copper, y=y, z=z, sides=sides - 2)
    return [case, tip]
