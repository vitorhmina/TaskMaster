const prisma = require('../data/client');
const { canSeeProject, canManageProject } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

// Method to retrieve all user projects associated with a project
exports.getProjectUsers = async (req, res) => {
    const projectId = toId(req.params.id);
    if (!projectId) return res.status(400).json({ msg: 'Invalid project id' });

    try {
        if (!await canSeeProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }
        const userProjects = await prisma.user_projects.findMany({
            where: {
                project_id: projectId,
            },
            include: {
                users: { select: { name: true } }
            },
            orderBy: { id: 'asc' },
        });

        // One entry per assignment in this project. It used to list every
        // assignment of each member, including their roles in other projects.
        res.status(200).json(userProjects.map(userProject => ({
            id: userProject.id,
            role: userProject.role,
            rating: userProject.rating,
            name: userProject.users ? userProject.users.name : null
        })));
    } catch (error) {
        fail(res, error);
    }
};

// Method to retrieve all projects the logged-in user is assigned to
exports.getUserProjects = async (req, res) => {
    try {
        const userProjects = await prisma.user_projects.findMany({
            where: {
                user_id: req.user.id,
            },
            include: {
                projects: {
                    include: {
                        tasks: true,
                    },
                },
            },
        });

        const projects = userProjects.filter(userProject => userProject.projects).map((userProject) => {
            const project = userProject.projects;
            return {
                ...project,
                totalTasks: project.tasks.length,
                completedTasks: project.tasks.filter(task => task.status === 'Completed').length,
            };
        });

        res.status(200).json(projects);
    } catch (error) {
        fail(res, error);
    }
};

// Method to return a user_project assignment by its id
exports.getById = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid assignment id' });

    try {
        const assignment = await prisma.user_projects.findUnique({
            where: {
                id: id,
            },
            include: {
                users: { select: { email: true } },
            },
        });

        if (!assignment) {
            return res.status(404).json({ msg: "User project not found" });
        }
        if (!await canSeeProject(req.user, assignment.project_id)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }

        res.status(200).json({
            id: assignment.id,
            role: assignment.role,
            rating: assignment.rating,
            user_id: assignment.user_id,
            project_id: assignment.project_id,
            email: assignment.users ? assignment.users.email : null,
        });
    } catch (error) {
        fail(res, error);
    }
};

// Method to assign a user to a project
exports.create = async (req, res) => {
    const { email, role } = req.body;
    // The app sends project_id, but this used to read only projectId, so
    // assignments made in the app were saved without a project
    const projectId = toId(req.body.project_id ?? req.body.projectId);
    if (!projectId || missing(req.body, ['email', 'role']).length) {
        return res.status(400).json({ msg: 'Email, role and project are required' });
    }

    try {
        if (!await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        const user = await prisma.users.findUnique({
            where: {
                email: email,
            },
        });

        if (!user) {
            return res.status(404).json({ msg: 'User not found with the provided email' });
        }

        const existingAssignment = await prisma.user_projects.findFirst({
            where: {
                user_id: user.id,
                project_id: projectId,
            },
        });

        if (existingAssignment) {
            return res.status(409).json({ msg: 'User is already assigned to this project' });
        }

        const newUserProject = await prisma.user_projects.create({
            data: {
                user_id: user.id,
                project_id: projectId,
                role: role,
            },
        });

        res.status(201).json(newUserProject);
    } catch (error) {
        fail(res, error);
    }
};

// Method to update a user's role or rating in a project. Only the project's
// managers can do it: there was no check at all before.
exports.update = async (req, res) => {
    const assignmentId = toId(req.params.id);
    if (!assignmentId) return res.status(400).json({ msg: 'Invalid assignment id' });
    const { role, rating } = req.body;

    try {
        const existingAssignment = await prisma.user_projects.findUnique({
            where: {
                id: assignmentId,
            },
        });

        if (!existingAssignment) {
            return res.status(404).json({ msg: 'Assignment not found' });
        }
        if (!await canManageProject(req.user, existingAssignment.project_id)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        const updatedAssignment = await prisma.user_projects.update({
            where: {
                id: assignmentId,
            },
            data: {
                rating: rating ?? existingAssignment.rating,
                role: role || existingAssignment.role,
            },
        });

        res.status(200).json(updatedAssignment);
    } catch (error) {
        fail(res, error);
    }
};

// Method to unassign a user from a project
exports.delete = async (req, res) => {
    const assignmentId = toId(req.params.id);
    if (!assignmentId) return res.status(400).json({ msg: 'Invalid assignment id' });

    try {
        const existingAssignment = await prisma.user_projects.findUnique({
            where: {
                id: assignmentId,
            },
        });

        if (!existingAssignment) {
            return res.status(404).json({ msg: 'Assignment not found' });
        }
        if (!await canManageProject(req.user, existingAssignment.project_id)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        await prisma.user_projects.delete({
            where: {
                id: assignmentId,
            },
        });

        res.status(200).json({ msg: 'User unassigned from project successfully' });
    } catch (error) {
        fail(res, error);
    }
};
