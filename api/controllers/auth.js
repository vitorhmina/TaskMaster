const bcrypt = require('bcryptjs');
const authenticateUtil = require('../utils/authenticate.js');
const prisma = require('../data/client');
const { USER } = require('../utils/access');
const { missing, fail } = require('../utils/http');

exports.signin = async (req, res) => {
    const { email, password } = req.body;
    if (missing(req.body, ['email', 'password']).length) {
        return res.status(400).json({ msg: 'Email and password are required' });
    }

    try {
        const user = await prisma.users.findUnique({
            where: {
                email: email,
            },
            include: {
                user_types: {
                    select: {
                        user_type: true
                    }
                }
            }
        });

        if (user && bcrypt.compareSync(password, user.password)) {
            const accessToken = authenticateUtil.generateAccessToken({
                id: user.id,
                name: user.name,
                user_type_id: user.user_type_id
            });

            return res.status(200).json({
                name: user.name,
                token: accessToken,
                user_id: user.id,
                user_type: user.user_types.user_type
            });
        }

        res.status(401).json({ msg: "Invalid login credentials" });
    } catch (error) {
        fail(res, error);
    }
};

exports.signup = async (req, res) => {
    const { name, email, password } = req.body;
    if (missing(req.body, ['name', 'email', 'password']).length) {
        return res.status(400).json({ msg: 'Name, email and password are required' });
    }
    // Same minimum as the app
    if (String(password).length < 6) {
        return res.status(400).json({ msg: 'The password needs at least 6 characters' });
    }

    try {
        const newUser = await prisma.users.create({
            data: {
                email: email,
                name: name,
                password: bcrypt.hashSync(password, 8),
                user_type_id: USER
            },
        });

        // The token needs the user type too, or every role check fails for new users
        const accessToken = authenticateUtil.generateAccessToken({
            id: newUser.id,
            name: newUser.name,
            user_type_id: USER
        });
        res.status(200).json({ name: newUser.name, token: accessToken });
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({ msg: 'That email is already registered' });
        }
        fail(res, error);
    }
};
