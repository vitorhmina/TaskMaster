const prisma = require('../data/client');

// Ids of the rows in user_types
const ADMIN = 1;
const MANAGER = 2;
const USER = 3;

const isAdmin = user => user.user_type_id === ADMIN;

const isMember = async (userId, projectId) => {
    if (!projectId) return false;
    const assignment = await prisma.user_projects.findFirst({
        where: { user_id: userId, project_id: projectId },
    });
    return assignment !== null;
};

// Admins see every project, everyone else only the ones they're on
const canSeeProject = async (user, projectId) =>
    isAdmin(user) || isMember(user.id, projectId);

// A project manager only manages the projects they're assigned to
const canManageProject = async (user, projectId) =>
    isAdmin(user) || (user.user_type_id === MANAGER && await isMember(user.id, projectId));

const isAssignedToTask = async (userId, taskId) => {
    const assignment = await prisma.user_tasks.findFirst({
        where: { user_id: userId, task_id: taskId },
    });
    return assignment !== null;
};

module.exports = { ADMIN, MANAGER, USER, isAdmin, canSeeProject, canManageProject, isAssignedToTask };
