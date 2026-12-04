// Ask the window manager to change one EWMH state on an already mapped window.
#include <X11/Xlib.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv) {
    if (argc != 3 || (strcmp(argv[2], "hide") && strcmp(argv[2], "show"))) return 2;
    char *end;
    Window window = strtoul(argv[1], &end, 10);
    if (!window || *end) return 2;
    Display *display = XOpenDisplay(NULL);
    if (!display) return 1;

    XEvent event = {0};
    event.xclient.type = ClientMessage;
    event.xclient.window = window;
    event.xclient.message_type = XInternAtom(display, "_NET_WM_STATE", False);
    event.xclient.format = 32;
    event.xclient.data.l[0] = !strcmp(argv[2], "hide"); // 1 adds, 0 removes
    event.xclient.data.l[1] = XInternAtom(display, "_NET_WM_STATE_SKIP_TASKBAR", False);
    event.xclient.data.l[3] = 1; // application request
    Status sent = XSendEvent(display, DefaultRootWindow(display), False,
                             SubstructureRedirectMask | SubstructureNotifyMask, &event);
    XCloseDisplay(display);
    return sent ? 0 : 1;
}
