"""Point the app at a throwaway database before any app module is imported, and force the simulated Swiggy MCP."""
import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="mess-shield-tests-")
os.environ["APP_DB_PATH"] = os.path.join(_tmp, "app.db")
os.environ["SWIGGY_MCP_MODE"] = "simulated"
