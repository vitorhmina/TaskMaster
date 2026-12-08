const prisma = require('../data/client');
const { isAdmin, canSeeProject, canManageProject, isAssignedToTask } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

const projectOfTask = async taskId => {
    const task = await prisma.tasks.findUnique({ where: { id: taskId } });
    return task ? task.project_id : undefined;
};

// Method to retrieve all observations associated with a task
exports.getTaskObservations = async (req, res) => {
    const taskId = toId(req.params.id);
    if (!taskId) return res.status(400).json({ msg: 'Invalid task id' });

    try {
        const projectId = await projectOfTask(taskId);
        if (projectId === undefined) return res.status(404).json({ msg: 'Task not found' });
        if (!await canSeeProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }

        const observations = await prisma.observations.findMany({
            where: {
                task_id: taskId,
            },
            orderBy: { id: 'asc' },
        });
        res.status(200).json(observations);
    } catch (error) {
        fail(res, error);
    }
};

// Method to get an observation by its id
exports.getById = async (req, res) => {
    const observationId = toId(req.params.id);
    if (!observationId) return res.status(400).json({ msg: 'Invalid observation id' });

    try {
        const observation = await prisma.observations.findUnique({
            where: {
                id: observationId,
            },
            include: { tasks: { select: { project_id: true } } },
        });

        if (!observation) {
            return res.status(404).json({ msg: 'Observation not found' });
        }
        const { tasks, ...rest } = observation;
        if (!await canSeeProject(req.user, tasks ? tasks.project_id : null)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }

        res.status(200).json(rest);
    } catch (error) {
        fail(res, error);
    }
};

// Method to create an observation on a task, by someone assigned to it or a
// manager of its project. The author is the logged-in user: it used to come
// from the request, so anyone could post as someone else.
exports.create = async (req, res) => {
    const { comments, photo } = req.body;
    const taskId = toId(req.body.taskId ?? req.body.task_id);
    if (!taskId || missing(req.body, ['comments']).length) {
        return res.status(400).json({ msg: 'Comments and task are required' });
    }

    try {
        const projectId = await projectOfTask(taskId);
        if (projectId === undefined) return res.status(404).json({ msg: 'Task not found' });
        if (!await isAssignedToTask(req.user.id, taskId) && !await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'You are not assigned to this task' });
        }

        const newObservation = await prisma.observations.create({
            data: {
                task_id: taskId,
                user_id: req.user.id,
                comments: comments,
                photo: photo,
            },
        });

        res.status(201).json(newObservation);
    } catch (error) {
        fail(res, error);
    }
};

// Method to update an observation, by its author
exports.update = async (req, res) => {
    const observationId = toId(req.params.id);
    if (!observationId) return res.status(400).json({ msg: 'Invalid observation id' });
    const { comments, photo } = req.body;

    try {
        const existingObservation = await prisma.observations.findUnique({
            where: {
                id: observationId,
            },
        });

        if (!existingObservation) {
            return res.status(404).json({ msg: 'Observation not found' });
        }
        if (existingObservation.user_id !== req.user.id && !isAdmin(req.user)) {
            return res.status(403).json({ msg: 'Only the author can edit an observation' });
        }

        const updatedObservation = await prisma.observations.update({
            where: {
                id: observationId,
            },
            data: {
                comments: comments || existingObservation.comments,
                photo: photo || existingObservation.photo,
            },
        });

        res.status(200).json(updatedObservation);
    } catch (error) {
        fail(res, error);
    }
};

// Method to delete an observation, by its author or a manager of the project
exports.delete = async (req, res) => {
    const observationId = toId(req.params.id);
    if (!observationId) return res.status(400).json({ msg: 'Invalid observation id' });

    try {
        const existingObservation = await prisma.observations.findUnique({
            where: {
                id: observationId,
            },
            include: { tasks: { select: { project_id: true } } },
        });

        if (!existingObservation) {
            return res.status(404).json({ msg: 'Observation not found' });
        }
        const projectId = existingObservation.tasks ? existingObservation.tasks.project_id : null;
        if (existingObservation.user_id !== req.user.id && !await canManageProject(req.user, projectId)) {
            return res.status(403).json({ msg: 'Only the author or a manager can delete an observation' });
        }

        await prisma.observations.delete({
            where: {
                id: observationId,
            },
        });

        res.status(200).json({ msg: 'Observation deleted successfully' });
    } catch (error) {
        fail(res, error);
    }
};
