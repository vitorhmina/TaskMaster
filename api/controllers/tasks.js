const prisma = require('../data/client');
const { canSeeProject, canManageProject } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

// Method to retrieve all tasks associated with a project
exports.getTasksByProjectId = async (req, res) => {
    const projectId = toId(req.params.id);
    if (!projectId) return res.status(400).json({ msg: 'Invalid project id' });

    try {
        if (!await canSeeProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }
        const tasks = await prisma.tasks.findMany({
            where: {
                project_id: projectId,
            },
            orderBy: { id: 'asc' },
        });

        res.status(200).json(tasks);
    } catch (error) {
        fail(res, error);
    }
};

// Return task by id
exports.getById = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid task id' });

    try {
        const task = await prisma.tasks.findUnique({
            where: {
                id: id,
            },
        })
        if (!task) return res.status(404).json({ msg: 'Task not found' });
        if (!await canSeeProject(req.user, task.project_id)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }
        res.status(200).json(task)
    } catch (error) {
        fail(res, error);
    }
}

exports.create = async (req, res) => {
    const { name, description, start_date, planned_end_date, status } = req.body;
    // The app sends project_id; older Postman requests used projectId
    const projectId = toId(req.body.project_id ?? req.body.projectId);
    if (!projectId || missing(req.body, ['name', 'start_date', 'planned_end_date']).length) {
        return res.status(400).json({ msg: 'Name, start date, planned end date and project are required' });
    }

    try {
        if (!await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        const createdTask = await prisma.tasks.create({
            data: {
                name,
                description,
                start_date: new Date(start_date),
                planned_end_date: new Date(planned_end_date),
                status,
                project_id: projectId
            },
        });

        res.status(201).json({ message: 'Task created successfully', task: createdTask });
    } catch (error) {
        fail(res, error);
    }
};

// Method to update a task. The permission check is on the task's own project:
// it used to be on a project id sent by the client, so a manager of one project
// could edit any task. A task also can't be moved to another project here.
exports.update = async (req, res) => {
    const taskId = toId(req.params.id);
    if (!taskId) return res.status(400).json({ msg: 'Invalid task id' });
    const { name, description, start_date, planned_end_date, actual_end_date, status } = req.body;

    try {
        const existingTask = await prisma.tasks.findUnique({
            where: {
                id: taskId,
            },
        });

        if (!existingTask) {
            return res.status(404).json({ msg: 'Task not found' });
        }
        if (!await canManageProject(req.user, existingTask.project_id)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        const updatedTask = await prisma.tasks.update({
            where: {
                id: taskId,
            },
            data: {
                name: name || existingTask.name,
                description: description || existingTask.description,
                start_date: start_date ? new Date(start_date) : existingTask.start_date,
                planned_end_date: planned_end_date ? new Date(planned_end_date) : existingTask.planned_end_date,
                actual_end_date: actual_end_date ? new Date(actual_end_date) : existingTask.actual_end_date,
                status: status || existingTask.status,
            },
        });

        res.status(200).json(updatedTask)
    } catch (error) {
        fail(res, error);
    }
};

// Method to delete a task by ID, with its assignments and observations
exports.delete = async (req, res) => {
    const taskId = toId(req.params.id);
    if (!taskId) return res.status(400).json({ msg: 'Invalid task id' });

    try {
        const existingTask = await prisma.tasks.findUnique({
            where: {
                id: taskId,
            },
        });

        if (!existingTask) {
            return res.status(404).json({ msg: 'Task not found' });
        }
        if (!await canManageProject(req.user, existingTask.project_id)) {
            return res.status(403).json({ msg: 'You are not a manager of this project' });
        }

        await prisma.$transaction([
            prisma.observations.deleteMany({ where: { task_id: taskId } }),
            prisma.user_tasks.deleteMany({ where: { task_id: taskId } }),
            prisma.tasks.delete({ where: { id: taskId } }),
        ]);

        res.status(200).json({ msg: 'Task deleted successfully' });
    } catch (error) {
        fail(res, error);
    }
};
