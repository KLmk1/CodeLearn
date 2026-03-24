export function notImplemented(operationName) {
  return function notImplementedHandler(req, res) {
    res.status(501).json({
      error: `${operationName} is not implemented yet`,
    });
  };
}

