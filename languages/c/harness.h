// Each case runs in its own process: a crash makes only that case fail.
#ifndef HARNESS_H
#define HARNESS_H

#include <sanitizer/asan_interface.h>
#include <signal.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

// Shared with the process of the case
static struct harness_result {
    bool finished;
    char failure[2000];
} *harness_result;

// Makes the case fail and explains why. The case stops here.
__attribute__((noreturn, format(printf, 1, 2), unused))
static void fail(const char *format, ...) {
    va_list values;
    va_start(values, format);
    vsnprintf(harness_result->failure, sizeof harness_result->failure, format, values);
    va_end(values);
    for (char *c = harness_result->failure; *c; c++) {
        if (*c == '\n' || *c == '\r') *c = ' ';
    }
    harness_result->finished = true;
    fflush(stdout);
    _exit(0);
}

static const char *const HARNESS_NO_BASE_CASE = "your code keeps calling itself. Is the base case of the recursion missing?";

// Finding the line of a crash can take seconds on a busy computer, and the tests have a time limit.
// After this time, the next crashes only say what happened.
#ifndef HARNESS_LINES_SECONDS
#define HARNESS_LINES_SECONDS 1.5
#endif
static struct timespec harness_start;

static bool harness_late(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return (double)(now.tv_sec - harness_start.tv_sec) + (double)(now.tv_nsec - harness_start.tv_nsec) / 1e9 > HARNESS_LINES_SECONDS;
}

// AddressSanitizer calls it before it looks for the lines
void __asan_on_error(void) {
    if (!harness_late()) return;
    const char *what = __asan_get_report_description();
    if (strstr(what, "stack-overflow")) fail("%s", HARNESS_NO_BASE_CASE);
    fail("your code crashed: %s", what);
}

// Explains a crash with what the sanitizers wrote, which also goes to stderr.
static void harness_explain(FILE *errors, int status) {
    char line[2000], cause[2000] = "";
    rewind(errors);
    while (fgets(line, sizeof line, errors)) {
        fputs(line, stderr);
        line[strcspn(line, "\n")] = '\0';
        char *found = strstr(line, "runtime error: ");
        if (!found && (found = strstr(line, "SUMMARY: AddressSanitizer: "))) found += strlen("SUMMARY: AddressSanitizer: ");
        if (found && !*cause) snprintf(cause, sizeof cause, "%s", found);
    }
    if (strstr(cause, "stack-overflow")) {
        printf("\n@@fail %s\n", HARNESS_NO_BASE_CASE);
    } else if (*cause) {
        printf("\n@@fail your code crashed: %s\n", cause);
    } else if (WIFSIGNALED(status)) {
        printf("\n@@fail your code crashed: %s\n", strsignal(WTERMSIG(status)));
    } else {
        printf("\n@@fail your code ended the program with exit code %d\n", WEXITSTATUS(status));
    }
}

// Runs one case. It passes if verify returns without calling fail.
__attribute__((unused))
static void check(const char *name, void (*verify)(void)) {
    if (!harness_result) {
        clock_gettime(CLOCK_MONOTONIC, &harness_start);
        setvbuf(stdout, NULL, _IOLBF, BUFSIZ);
        harness_result = mmap(NULL, sizeof *harness_result, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANON, -1, 0);
        if (harness_result == MAP_FAILED) { perror("mmap"); exit(1); }
    }
    memset(harness_result, 0, sizeof *harness_result);
    printf("\n@@case %s\n", name);
    fflush(NULL);

    FILE *errors = tmpfile();
    if (!errors) { perror("tmpfile"); exit(1); }
    pid_t child = fork();
    if (child < 0) { perror("fork"); exit(1); }
    if (child == 0) {
        struct rlimit most = { 10000000, 10000000 };
        setrlimit(RLIMIT_FSIZE, &most);
        dup2(fileno(errors), STDERR_FILENO);
        // macOS forgets it after fork, and without it nobody can report that the stack is full
        static char spare[1 << 20];
        sigaltstack(&(stack_t){ .ss_sp = spare, .ss_size = sizeof spare }, NULL);
        verify();
        harness_result->finished = true;
        fflush(stdout);
        _exit(0);
    }
    int status = 0;
    waitpid(child, &status, 0);
    if (!harness_result->finished) harness_explain(errors, status);
    else if (*harness_result->failure) printf("\n@@fail %s\n", harness_result->failure);
    else printf("\n@@pass\n");
    fclose(errors);

    // Finding the line of a crash starts a slow program. After the first crash, start it here once: the next cases share it
    static bool ready;
    if (!harness_result->finished && !ready && !harness_late()) {
        char line[200];
        __sanitizer_symbolize_pc((void *)check, "%L", line, sizeof line);
        ready = true;
    }
}

__attribute__((unused))
static void end(void) {
    printf("\n@@end\n");
}

#endif
