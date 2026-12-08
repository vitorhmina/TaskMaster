// Turns a route or body value into a positive integer id, or null if it isn't one
exports.toId = value => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

exports.missing = (body, fields) => fields.filter(field => body[field] === undefined || body[field] === '');

// Database errors used to be sent back as they were, which showed the client
// table and column names. Known cases get a proper status, the rest a plain 500.
exports.fail = (res, error) => {
    if (error.code === 'P2002') {
        return res.status(409).json({ msg: 'That already exists' });
    }
    if (error.code === 'P2025') {
        return res.status(404).json({ msg: 'Not found' });
    }
    if (error.name === 'PrismaClientValidationError') {
        return res.status(400).json({ msg: 'Invalid data' });
    }
    console.error(error);
    res.status(500).json({ msg: 'Internal server error' });
};
