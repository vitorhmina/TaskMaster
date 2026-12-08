const prisma = require('../data/client');
const { canSeeProject, canManageProject } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

const projectOfTask = async taskId => {
    const task = await prisma.tasks.findUnique({ where: { id: taskId } });
    return task ? task.project_id : undefined;
};

// Method to retrieve all users assigned to a task
exports.getTaskUsers = async (req, res) => {
    const taskId = toId(req.params.id);
    if (!taskId) return res.status(400).json({ msg: 'Invalid task id' });

    try {
        const projectId = await projectOfTask(taskId);
        if (projectId === undefined) return res.status(404).json({ msg: 'Task not found' });
        if (!await canSeeProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }

        const userTasks = await prisma.user_tasks.findMany({
            where: {
                task_id: taskId,
            },
            include: {
                users: { select: { name: true } }
            },
            orderBy: { id: 'asc' },
        });

        // One entry per assignment to this task, not every task of each user
        res.status(200).json(userTasks.map(userTask => ({
            id: userTask.id,
            date: userTask.date,
            location: userTask.location,
            completion_rate: userTask.completion_rate,
            time_spent: userTask.time_spent,
            name: userTask.users ? userTask.users.name : null
        })));
    } catch (error) {
        fail(res, error);
    }
};

// Method to retrieve all tasks the logged-in user is assigned to
exports.getUserTasks = async (req, res) => {
    try {
        const userTasks = await prisma.user_tasks.findMany({
            where: {
                user_id: req.user.id,
            },
            include: {
                tasks: true,
            },
        });

        res.status(200).json(userTasks.map((userTask) => userTask.tasks).filter(Boolean));
    } catch (error) {
        fail(res, error);
    }
};

// Method to return a user_task assignment by its id
exports.getById = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid assignment id' });

    try {
        const assignment = await prisma.user_tasks.findUnique({
            where: {
                id: id,
            },
            include: {
                users: { select: { email: true } },
                tasks: { select: { project_id: true } },
            },
        });

        if (!assignment) {
            return res.status(404).json({ msg: "User task not found" });
        }
        if (!await canSeeProject(req.user, assignment.tasks ? assignment.tasks.project_id : null)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }

        res.status(200).json({
            id: assignment.id,
            date: assignment.date,
            location: assignment.location,
            completion_rate: assignment.completion_rate,
            time_spent: assignment.time_spent,
            user_id: assignment.user_id,
            task_id: assignment.task_id,
            email: assignment.users ? assignment.users.email : null,
        });
    } catch (error) {
        fail(res, error);
    }
};

// Method to assign a user to a task. Only the project's managers can, and only
// people on the project can be assigned. Before, anyone could assign anyone.
exports.create = async (req, res) => {
    const { email, date } = req.body;
    // The app sends task_id, but this used to read only taskId
    const taskId = toId(req.body.task_id ?? req.body.taskId);
    if (!taskId || missing(req.body, ['email']).length) {
        return res.status(400).json({ msg: 'Email and task are required' });
    }

    try {
        const projectId = await projectOfTask(taskId);
        if (projectId === undefined) return res.status(404).json({ msg: 'Task not found' });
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

        const onProject = await prisma.user_projects.findFirst({
            where: { user_id: user.id, project_id: projectId },
        });
        if (!onProject) {
            return res.status(400).json({ msg: 'That user is not assigned to the project' });
        }

        const existingAssignment = await prisma.user_tasks.findFirst({
            where: {
                user_id: user.id,
                task_id: taskId,
            },
        });

        if (existingAssignment) {
            return res.status(409).json({ msg: 'User is already assigned to this task' });
        }

        const newUserTask = await prisma.user_tasks.create({
            data: {
                user_id: user.id,
                task_id: taskId,
                date: date ? new Date(date) : null,
            },
        });

        res.status(201).json(newUserTask);
    } catch (error) {
        fail(res, error);
    }
};

// Method to update a task assignment (date, location, progress, time spent).
// The assigned user or a manager of the project can do it. This used to update
// the user_projects row with the same id instead of the user_tasks one.
exports.update = async (req, res) => {
    const assignmentId = toId(req.params.id);
    if (!assignmentId) return res.status(400).json({ msg: 'Invalid assignment id' });
    const { date, location, completion_rate, time_spent } = req.body;

    try {
        const existingAssignment = await prisma.user_tasks.findUnique({
            where: {
                id: assignmentId,
            },
            include: { tasks: { select: { project_id: true } } },
        });

        if (!existingAssignment) {
            return res.status(404).json({ msg: 'Assignment not found' });
        }
        const projectId = existingAssignment.tasks ? existingAssignment.tasks.project_id : null;
        if (existingAssignment.user_id !== req.user.id && !await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this task' });
        }

        const updatedAssignment = await prisma.user_tasks.update({
            where: {
                id: assignmentId,
            },
            data: {
                date: date ? new Date(date) : existingAssignment.date,
                location: location || existingAssignment.location,
                completion_rate: completion_rate ?? existingAssignment.completion_rate,
                time_spent: time_spent ?? existingAssignment.time_spent,
            },
        });

        res.status(200).json(updatedAssignment);
    } catch (error) {
        fail(res, error);
    }
};

// Method to unassign a user from a task. Like update, this used to delete
// from user_projects, removing someone from a project instead.
exports.delete = async (req, res) => {
    const assignmentId = toId(req.params.id);
    if (!assignmentId) return res.status(400).json({ msg: 'Invalid assignment id' });

    try {
        const existingAssignment = await prisma.user_tasks.findUnique({
            where: {
                id: assignmentId,
            },
            include: { tasks: { select: { project_id: true } } },
        });

        if (!existingAssignment) {
            return res.status(404).json({ msg: 'Assignment not found' });
        }
        const projectId = existingAssignment.tasks ? existingAssignment.tasks.project_id : null;
        if (!await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        await prisma.user_tasks.delete({
            where: {
                id: assignmentId,
            },
        });

        res.status(200).json({ msg: 'User unassigned from task successfully' });
    } catch (error) {
        fail(res, error);
    }
};
