// Validates req.body / req.query against a zod schema; replaces them with the parsed values.
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    return res.status(400).json({ message: 'Validation failed', details });
  }
  req[source] = result.data;
  next();
};
