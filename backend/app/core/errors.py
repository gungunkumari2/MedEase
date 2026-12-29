class PortalError(Exception):
    """An expected failure. The frontend branches on `code`, never on `message`."""

    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status
