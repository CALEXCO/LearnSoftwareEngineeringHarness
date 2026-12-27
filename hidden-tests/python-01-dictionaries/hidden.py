from dictionaries import group_by_length
from harness import check, end


def compare(words, want):
    def verify():
        got = group_by_length(list(words))
        if got != want:
            raise AssertionError(f"group_by_length({words}): expected {want}, got {got}")
    return verify


def keeps_input():
    given = ["bb", "a"]
    group_by_length(given)
    if given != ["bb", "a"]:
        raise AssertionError(f"the input list was ['bb', 'a'] and after calling your function it is {given}")


check("groups words by length", compare(["hi", "sun", "go"], {2: ["hi", "go"], 3: ["sun"]}))
check("keeps the original order", compare(["to", "at", "by"], {2: ["to", "at", "by"]}))
check("keeps repeated words", compare(["go", "go"], {2: ["go", "go"]}))
check("groups the empty string under 0", compare(["", "a"], {0: [""], 1: ["a"]}))
check("empty list", compare([], {}))
check("does not modify the input list", keeps_input)
end()
