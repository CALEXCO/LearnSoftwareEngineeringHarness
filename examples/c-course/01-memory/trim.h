#ifndef TRIM_H
#define TRIM_H

// Returns a new string without the spaces at the start and at the end.
// The caller must free it.
char *trim(const char *text);

#endif
