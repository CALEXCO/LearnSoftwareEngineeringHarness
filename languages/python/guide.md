- Student files are modules in the root folder, named after the topic, for example `dictionaries.py`. Do not use the name of a standard library module.
- There is exactly one hidden test file: `hidden.py`. It imports the student's module and `check` and `end` from `harness`, and its last line is `end()`.
- A check fails by raising `AssertionError` with a message. Do not use bare `assert` without a message.
- To test that an exception is raised, catch it inside the check and raise `AssertionError` if it did not happen.

```python
from harness import check, end
from sums import add


def adds():
    got = add(2, 3)
    if got != 5:
        raise AssertionError(f"add(2, 3): expected 5, got {got}")


check("adds two positive numbers", adds)
end()
```

## Tests that the student writes (final project), or that come with a change to review

The file is `test_project.py` and uses the standard `unittest` module. It uses public names only.

```python
import unittest

from sums import add


class SumsTest(unittest.TestCase):
    def test_adds_two_numbers(self):
        self.assertEqual(add(2, 3), 5)


if __name__ == "__main__":
    unittest.main()
```
