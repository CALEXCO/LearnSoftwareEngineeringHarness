def check(name, verify):
    """Run one case. verify fails by raising an AssertionError that explains why."""
    print(f"\n@@case {name}")
    try:
        verify()
    except AssertionError as e:
        print(f"\n@@fail {e}")
    except BaseException as e:
        print(f"\n@@fail your code raised {type(e).__name__}: {e}")
    else:
        print("\n@@pass")


def end():
    print("\n@@end")
