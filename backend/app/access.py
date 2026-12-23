# app/access.py  -  Permissions page la kuduththa access ah backend la check pannum
from rest_framework.exceptions import PermissionDenied

# Permissions page la manage pannaadha (admin illaadha) employee ku default
SELF_SERVICE = {"timesheets.view", "timesheets.create", "timesheets.update", "scheduler.view"}


def server_access(me):
    """/permissions/me/ return pannura adhe dict: {managed, modules, permissions}."""
    if not hasattr(me, "_access"):
        from .permission import access_of  # permissions.py la irukkanum
        me._access = access_of(me)
    return me._access


def is_managed(me, module):
    a = server_access(me)
    return bool(a.get("managed")) and module in a.get("modules", [])


def can(me, key):
    from .timesheet import is_admin
    if me.auth_user.is_superuser:
        return True
    module = key.split(".")[0]
    if is_managed(me, module):
        granted = server_access(me).get("permissions", [])
        if key == f"{module}.view":  # edhaavadhu oru access irundhaa view um undu
            return any(p.startswith(module + ".") for p in granted)
        return key in granted
    return is_admin(me) or key in SELF_SERVICE


def require(me, key):
    if not can(me, key):
        raise PermissionDenied("You do not have permission for this action.")


def sees_all(me, module):
    """Organization la ellaarayum paakka mudiyumaa? Illana thannoda record mattum."""
    from .timesheet import is_admin
    if me.auth_user.is_superuser:
        return True
    if is_managed(me, module):
        return can(me, f"{module}.view")
    return is_admin(me)