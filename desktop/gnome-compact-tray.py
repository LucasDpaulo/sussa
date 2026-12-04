"""Compact indicator for GNOME AppIndicators (activation and menu-open events)."""
import os
import sys
import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus()
loop = GLib.MainLoop()
SNI = 'org.kde.StatusNotifierItem'
MENU = 'com.canonical.dbusmenu'
MENU_PATH = '/Menu'
labels = {1: 'Abrir em tela cheia', 2: 'Sair'}


def action(name):
    print(name, flush=True)


class Indicator(dbus.service.Object):
    @dbus.service.method('org.freedesktop.DBus.Properties', in_signature='ss', out_signature='v')
    def Get(self, interface, name):
        return self.GetAll(interface)[name]

    @dbus.service.method('org.freedesktop.DBus.Properties', in_signature='s', out_signature='a{sv}')
    def GetAll(self, interface):
        return dict(Category='ApplicationStatus', Id='sussa-compact', Title='Sussa',
                    Status='Active', IconName=sys.argv[1], ItemIsMenu=False,
                    Menu=dbus.ObjectPath(MENU_PATH)) if interface == SNI else {}

    @dbus.service.method(SNI, in_signature='ii')
    def Activate(self, x, y):
        action('locate')

    @dbus.service.method(SNI, in_signature='ii')
    def SecondaryActivate(self, x, y):
        action('locate')


class Menu(dbus.service.Object):
    @dbus.service.method(MENU, in_signature='iias', out_signature='u(ia{sv}av)')
    def GetLayout(self, parent, depth, names):
        def item(i):
            props = {'label': labels[i]} if i else {'children-display': 'submenu'}
            return dbus.Struct((dbus.Int32(i), dbus.Dictionary(props, signature='sv'),
                                dbus.Array([], signature='v')), signature='ia{sv}av')
        if parent:
            return 1, item(parent)
        return 1, (0, {'children-display': 'submenu'}, [item(i) for i in labels] if depth else [])

    @dbus.service.method(MENU, in_signature='aias', out_signature='a(ia{sv})')
    def GetGroupProperties(self, ids, names):
        return [(i, {'label': labels[i]}) for i in (ids or labels) if i in labels]

    @dbus.service.method(MENU, in_signature='i', out_signature='b')
    def AboutToShow(self, item):
        return False

    @dbus.service.method(MENU, in_signature='isvu')
    def Event(self, item, event, data, timestamp):
        if item == 0 and event == 'opened':
            action('locate')
        elif event == 'clicked' and item in labels:
            action('fullscreen' if item == 1 else 'quit')


indicator = Indicator(bus, '/StatusNotifierItem')
menu = Menu(bus, MENU_PATH)
watcher = bus.get_object('org.kde.StatusNotifierWatcher', '/StatusNotifierWatcher')
watcher.RegisterStatusNotifierItem('/StatusNotifierItem', dbus_interface='org.kde.StatusNotifierWatcher')
action('ready')
# Electron closes this pipe when the miniaturized window is restored or exits.
GLib.io_add_watch(sys.stdin, GLib.IO_HUP | GLib.IO_IN, lambda *_: loop.quit())
loop.run()
