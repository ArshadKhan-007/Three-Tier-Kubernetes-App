import { afterEach, expect, it, vi } from 'vitest'
import apiClient from '../src/services/apiClient'
import { getTasks, createTask, deleteTask } from '../src/services/taskService'

afterEach(() => vi.restoreAllMocks())

it('requests the tasks endpoint', async () => {
  const response = [{ id: 1, title: 'Test' }]
  const request = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: response })
  expect(await getTasks()).toEqual(response)
  expect(request).toHaveBeenCalledWith('/items')
})

it('posts a new task', async () => {
  const payload = { title: 'New' }
  const response = { id: 2, ...payload }
  const request = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: response })
  expect(await createTask(payload)).toEqual(response)
  expect(request).toHaveBeenCalledWith('/items', payload)
})

it('deletes a task by ID', async () => {
  const request = vi.spyOn(apiClient, 'delete').mockResolvedValue({})
  await deleteTask(2)
  expect(request).toHaveBeenCalledWith('/items/2')
})
