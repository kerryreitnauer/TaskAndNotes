const express = require('express');
const path = require('path');
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
// This assumes the environment is authenticated.
// In a local environment, you would need to set the GOOGLE_APPLICATION_CREDENTIALS
// environment variable to point to your service account key file.
try {
  admin.initializeApp({
    // projectId is read from the environment variable GOOGLE_CLOUD_PROJECT
  });
} catch (error) {
  console.error('Firebase Admin SDK initialization error:', error);
}

const db = admin.firestore();
const dataDocRef = db.collection('taskflow-data').doc('singleton');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware to parse JSON request bodies
app.use(express.json());

// Helper function to get the current data from Firestore
const getData = async () => {
    const doc = await dataDocRef.get();
    if (!doc.exists) {
        // Create the document with default data if it doesn't exist
        const defaultData = {
            tasks: { 'default': [] },
            notes: { 'default': [] },
            taskFolders: ['default'],
            noteFolders: ['default']
        };
        await dataDocRef.set(defaultData);
        return defaultData;
    }
    return doc.data();
};

// API route to get all data
app.get('/api/data', async (req, res) => {
    try {
        const data = await getData();
        res.json(data);
    } catch (error) {
        console.error("Error fetching data:", error);
        res.status(500).send('Error fetching data');
    }
});

// API routes for tasks
app.post('/api/tasks', async (req, res) => {
    try {
        const { folder, task } = req.body;
        const data = await getData();
        if (!data.tasks[folder]) {
            return res.status(400).json({ message: 'Folder not found' });
        }
        task.id = Date.now();
        data.tasks[folder].unshift(task);
        await dataDocRef.set(data);
        res.status(201).json(task);
    } catch (error) {
        console.error("Error adding task:", error);
        res.status(500).send('Error adding task');
    }
});

app.delete('/api/tasks/:folder/:id', async (req, res) => {
    try {
        const { folder, id } = req.params;
        const taskId = parseInt(id, 10);
        const data = await getData();

        if (!data.tasks[folder]) {
            return res.status(404).json({ message: 'Folder not found' });
        }
        const taskIndex = data.tasks[folder].findIndex(t => t.id === taskId);
        if (taskIndex === -1) {
            return res.status(404).json({ message: 'Task not found' });
        }
        data.tasks[folder].splice(taskIndex, 1);
        await dataDocRef.set(data);
        res.status(204).send();
    } catch (error) {
        console.error("Error deleting task:", error);
        res.status(500).send('Error deleting task');
    }
});

// API routes for task folders
app.post('/api/taskFolders', async (req, res) => {
    try {
        const { name } = req.body;
        const data = await getData();
        if (data.taskFolders.includes(name)) {
            return res.status(409).json({ message: 'Folder already exists' });
        }
        data.taskFolders.push(name);
        data.tasks[name] = [];
        await dataDocRef.set(data);
        res.status(201).json({ name });
    } catch (error) {
        console.error("Error adding folder:", error);
        res.status(500).send('Error adding folder');
    }
});

app.delete('/api/taskFolders/:name', async (req, res) => {
    try {
        const { name } = req.params;
        const data = await getData();
        if (name === 'default') {
            return res.status(400).json({ message: 'Cannot delete default folder' });
        }
        const folderIndex = data.taskFolders.indexOf(name);
        if (folderIndex === -1) {
            return res.status(404).json({ message: 'Folder not found' });
        }
        data.taskFolders.splice(folderIndex, 1);
        delete data.tasks[name];
        await dataDocRef.set(data);
        res.status(204).send();
    } catch (error) {
        console.error("Error deleting folder:", error);
        res.status(500).send('Error deleting folder');
    }
});

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Fallback to index.html for single-page application routing
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'taskflow_fixed.html'));
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
