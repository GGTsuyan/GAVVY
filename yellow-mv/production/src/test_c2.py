"""test C in colour"""
from test_c import *
from flip_grade import grade
import test_c as _c
LOOK=dict(level=.42,grain=.050)
def GRADE(x,o): return grade(x)
SHOTS=_c.SHOTS; BEND=[(124,7),(215,7),(243,5),(244,9)]
AFTER=lambda q:q
def measure(): return _c.measure()
