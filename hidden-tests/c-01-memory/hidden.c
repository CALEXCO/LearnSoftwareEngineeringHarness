#include "harness.h"
#include "trim.h"

static void compare(const char *text, const char *want) {
    char *got = trim(text);
    if (!got) fail("trim(\"%s\"): expected \"%s\", got NULL", text, want);
    if (strcmp(got, want) != 0) fail("trim(\"%s\"): expected \"%s\", got \"%s\"", text, want, got);
    free(got);
}

static void both_ends(void) { compare("  hello ", "hello"); }
static void inner_spaces(void) { compare(" hello  big world ", "hello  big world"); }
static void only_spaces(void) { compare("   ", ""); }
static void empty(void) { compare("", ""); }

static void new_string(void) {
    char text[] = "hello";
    char *got = trim(text);
    if (!got) fail("trim(\"hello\"): expected \"hello\", got NULL");
    if (got == text) fail("trim(\"hello\") returned the original text, not a new string");
    text[0] = 'j';
    if (strcmp(got, "hello") != 0) fail("the result changed to \"%s\" after changing the original text", got);
    free(got);
}

static void keeps_original(void) {
    char text[] = " hi ";
    free(trim(text));
    if (strcmp(text, " hi ") != 0) fail("the text was \" hi \" and after calling your function it is \"%s\"", text);
}

int main(void) {
    check("removes the spaces at both ends", both_ends);
    check("keeps the spaces between words", inner_spaces);
    check("only spaces", only_spaces);
    check("empty text", empty);
    check("returns a new string", new_string);
    check("does not modify the original text", keeps_original);
    end();
}
