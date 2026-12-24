import { useEffect, useState } from "react";

import {
  getTasks,
  createTask,
  deleteTask,
} from "../services/taskService";

const useTasks = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const addTask = async (task) => {
    const createdTask = await createTask(task);

    setTasks((prev) => [...prev, createdTask]);
  };

  const removeTask = async (id) => {
    await deleteTask(id);

    setTasks((prev) =>
      prev.filter((task) => task.id !== id)
    );
  };

  useEffect(() => {
    let active = true;

    getTasks()
      .then((data) => {
        if (active) setTasks(data);
      })
      .catch((error) => {
        if (active) console.error(error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return {
    tasks,
    loading,
    addTask,
    removeTask,
  };
};

export default useTasks;