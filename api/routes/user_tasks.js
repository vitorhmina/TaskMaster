const userTasksRouter = require('express').Router();
const controller = require('../controllers/user_tasks');
const authMiddleware = require('../middlewares/auth');
const authorizeUserTypes = require('../middlewares/authorizeUserTypes');

//use auth middleware
userTasksRouter.use(authMiddleware);

//projects CRUD
userTasksRouter.get('/getTaskUsers/:id', controller.getTaskUsers); // get all users assigned to a task
userTasksRouter.get('/getUserTasks', controller.getUserTasks); // get all tasks a user is assigned to
userTasksRouter.get('/:id', controller.getById); // get a user assignement to a task by id
userTasksRouter.post('/create', controller.create); // assign a user to a task
userTasksRouter.put('/update/:id', controller.update); // update a user task assignement
userTasksRouter.delete('/delete/:id', controller.delete); // unassign a user from a task

module.exports = userTasksRouter;