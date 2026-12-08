const prisma = require('../data/client');
const { isAdmin, canSeeProject } = require('../utils/access');
const { toId, missing, fail } = require('../utils/http');

const withTaskCounts = project => ({
    ...project,
    totalTasks: project.tasks.length,
    completedTasks: project.tasks.filter(task => task.status === 'Completed').length,
});

// Method to return all projects: every project for an admin, otherwise only the
// projects the user is assigned to (any logged-in user used to see all of them)
exports.getAll = async (req, res) => {
    try {
        const projects = await prisma.projects.findMany({
            where: isAdmin(req.user) ? {} : { user_projects: { some: { user_id: req.user.id } } },
            include: {
                tasks: true,
            },
            orderBy: { id: 'asc' },
        });

        res.status(200).json(projects.map(withTaskCounts));
    } catch (error) {
        fail(res, error);
    }
};

// Method to return a project by its id
exports.getById = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid project id' });

    try {
        const project = await prisma.projects.findUnique({
            where: {
                id: id,
            },
        })
        if (!project) return res.status(404).json({ msg: 'Project not found' });
        if (!await canSeeProject(req.user, id)) {
            return res.status(403).json({ msg: 'You are not assigned to this project' });
        }
        res.status(200).json(project)
    } catch (error) {
        fail(res, error);
    }
}

// Method to create a project
exports.create = async (req, res) => {
    const { name, description, start_date, planned_end_date, status } = req.body;
    if (missing(req.body, ['name', 'description', 'start_date', 'planned_end_date']).length) {
        return res.status(400).json({ msg: 'Name, description, start date and planned end date are required' });
    }

    try {
        const project = await prisma.projects.create({
            data: {
                name: name,
                description: description,
                start_date: new Date(start_date),
                planned_end_date: new Date(planned_end_date),
                // The app lets you pick the status; it used to be replaced with "Active", which the app doesn't show
                status: status || "Not Started"
            },
        })
        res.status(201).json(project)
    } catch (error) {
        fail(res, error);
    }
}

// Method to update a project
exports.update = async (req, res) => {
    const projectId = toId(req.params.id);
    if (!projectId) return res.status(400).json({ msg: 'Invalid project id' });
    const { name, description, start_date, planned_end_date, actual_end_date, status } = req.body;

    try {
        const existingProject = await prisma.projects.findUnique({
            where: {
                id: projectId,
            },
        });

        if (!existingProject) {
            return res.status(404).json({ msg: 'Project not found' });
        }

        const updatedProject = await prisma.projects.update({
            where: {
                id: projectId,
            },
            data: {
                name: name || existingProject.name,
                description: description || existingProject.description,
                start_date: start_date ? new Date(start_date) : existingProject.start_date,
                planned_end_date: planned_end_date ? new Date(planned_end_date) : existingProject.planned_end_date,
                actual_end_date: actual_end_date ? new Date(actual_end_date) : existingProject.actual_end_date,
                status: status || existingProject.status,
            },
        });

        res.status(200).json(updatedProject);
    } catch (error) {
        fail(res, error);
    }
};

// Method to delete a project. Its tasks, assignments and observations go with
// it: the foreign keys don't cascade, so deleting a project with tasks used to fail.
exports.delete = async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ msg: 'Invalid project id' });
    const ofProject = { tasks: { project_id: id } };

    try {
        await prisma.$transaction([
            prisma.observations.deleteMany({ where: ofProject }),
            prisma.user_tasks.deleteMany({ where: ofProject }),
            prisma.tasks.deleteMany({ where: { project_id: id } }),
            prisma.user_projects.deleteMany({ where: { project_id: id } }),
            prisma.projects.delete({ where: { id: id } }),
        ]);

        res.status(200).send("Project deleted successfully");
    } catch (error) {
        fail(res, error);
    }
};
