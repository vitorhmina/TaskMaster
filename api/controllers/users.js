const bcrypt = require('bcryptjs');
const prisma = require('../data/client');
const { MANAGER, isAdmin } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

const withType = { user_types: { select: { user_type: true } } };

// What the API shows of a user. The password hash used to be part of it.
const publicUser = user => ({
    id: user.id,
    email: user.email,
    name: user.name,
    photo: user.photo,
    user_type: user.user_types ? user.user_types.user_type : null
});

// Method to return all users
exports.getAll = async (req, res) => {
    try {
        const users = await prisma.users.findMany({ include: withType, orderBy: { id: 'asc' } });
        res.status(200).json(users.map(publicUser));
    } catch (error) {
        fail(res, error);
    }
}

// Method to return all project managers
exports.getManagers = async (req, res) => {
    try {
        const managers = await prisma.users.findMany({
            where: {
                user_type_id: MANAGER,
            },
            include: withType,
        });
        res.status(200).json(managers.map(publicUser))
    } catch (error) {
        fail(res, error);
    }
}

// Method to return a user by its id, to an admin or to the user themselves
exports.getById = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid user id' });
    if (!isAdmin(req.user) && req.user.id !== id) {
        return res.status(403).json({ msg: 'Unauthorized access' });
    }

    try {
        const user = await prisma.users.findUnique({ where: { id: id }, include: withType });
        if (!user) return res.status(404).json({ msg: 'User not found' });
        res.status(200).json(publicUser(user))
    } catch (error) {
        fail(res, error);
    }
}

// Method to create a user
exports.create = async (req, res) => {
    const { name, email, password, user_type } = req.body;
    if (missing(req.body, ['name', 'email', 'password', 'user_type']).length) {
        return res.status(400).json({ msg: 'Name, email, password and user type are required' });
    }

    try {
        const userType = await prisma.user_types.findUnique({
            where: {
                user_type: user_type
            }
        });

        if (!userType) {
            return res.status(400).json({ msg: "User type not found" });
        }

        const newUser = await prisma.users.create({
            data: {
                name: name,
                email: email,
                password: bcrypt.hashSync(password, 8),
                user_type_id: userType.id
            },
            include: withType,
        })
        res.status(201).json(publicUser(newUser))
    } catch (error) {
        fail(res, error);
    }
}

// Method to update a user. Users can edit their own profile, but only an
// admin can change someone's user type: the app sends it on every profile save.
exports.update = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid user id' });
    const admin = isAdmin(req.user);
    if (!admin && req.user.id !== id) {
        return res.status(403).json({ msg: 'Unauthorized access' });
    }
    const { name, email, password, photo, user_type } = req.body;

    try {
        const existingUser = await prisma.users.findUnique({
            where: {
                id: id,
            },
        });

        if (!existingUser) {
            return res.status(404).json({ msg: "User not found" });
        }

        let userTypeId = existingUser.user_type_id;
        if (admin && user_type) {
            const userType = await prisma.user_types.findUnique({
                where: {
                    user_type: user_type,
                },
            });
            if (!userType) {
                return res.status(400).json({ msg: "User type not found" });
            }
            userTypeId = userType.id;
        }

        const updatedUser = await prisma.users.update({
            where: {
                id: id,
            },
            data: {
                name: name || existingUser.name,
                email: email || existingUser.email,
                password: password ? bcrypt.hashSync(password, 8) : existingUser.password,
                photo: photo || existingUser.photo,
                user_type_id: userTypeId,
            },
            include: withType,
        });

        res.status(200).json(publicUser(updatedUser));
    } catch (error) {
        fail(res, error);
    }
};

exports.delete = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid user id' });

    try {
        await prisma.$transaction([
            prisma.user_projects.deleteMany({
                where: {
                    user_id: id,
                },
            }),
            prisma.user_tasks.deleteMany({
                where: {
                    user_id: id,
                },
            }),
            prisma.observations.deleteMany({
                where: {
                    user_id: id,
                },
            }),
            prisma.users.delete({
                where: {
                    id: id,
                },
            }),
        ]);

        res.status(200).send("User deleted successfully");
    } catch (error) {
        fail(res, error);
    }
};
