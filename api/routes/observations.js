const observationRouter = require('express').Router();
const controller = require('../controllers/observations');
const authMiddleware = require('../middlewares/auth');
const authorizeUserTypes = require('../middlewares/authorizeUserTypes');

//use auth middleware
observationRouter.use(authMiddleware);

//projects CRUD
observationRouter.get('/getTaskObservations/:id', controller.getTaskObservations); // get all observations
observationRouter.get('/:id', controller.getById); // get observation by id
observationRouter.post('/create', controller.create); // Create new observation
observationRouter.put('/update/:id', controller.update); // Update observation
observationRouter.delete('/delete/:id', controller.delete); // Delete observation

module.exports = observationRouter;