# make test: compiles your code with tests.c and runs your tests.
# The sanitizers stop the program at the first memory error or undefined behavior, and say where it is.
CFLAGS := -std=gnu17 -g -Wall -Wextra -Werror=implicit-function-declaration -Werror=int-conversion \
	-Werror=incompatible-pointer-types -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer

# On a Mac the mathematical functions need no library, and linking it breaks the reports of the sanitizers
ifneq ($(shell uname),Darwin)
MATH := -lm
endif

# Each of these files has its own main
MAINS := main.c tests.c hidden.c
CODE := $(filter-out $(MAINS),$(wildcard *.c))

.PHONY: test
test: target/tests
	./target/tests

target/%: %.c $(CODE) $(wildcard *.h)
	@mkdir -p target
	$(CC) $(CFLAGS) -o $@ $< $(CODE) $(MATH)
