"""
MySQL driver fallback.

Django's MySQL backend wants `mysqlclient`. If it isn't installed but the pure-Python
`PyMySQL` is, this makes PyMySQL stand in for it, so either one works on Windows.
Has no effect when you use SQLite or PostgreSQL.
"""
try:
    import MySQLdb  # noqa: F401  (mysqlclient is installed)
except ImportError:
    try:
        import pymysql

        pymysql.version_info = (2, 2, 1, "final", 0)  # satisfy Django's version check
        pymysql.install_as_MySQLdb()
    except ImportError:
        pass
