import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../src/App'
import { createTask, deleteTask, getTasks } from '../src/services/taskService'

vi.mock('../src/services/taskService', () => ({
  getTasks: vi.fn(),
  createTask: vi.fn(),
  deleteTask: vi.fn(),
}))

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(cleanup)

describe('Task Manager', () => {
  it('loads and displays existing tasks', async () => {
    getTasks.mockResolvedValue([{ id: 1, title: 'Existing task' }])
    render(<App />)
    expect(screen.getByText('Loading...')).toBeTruthy()
    expect(await screen.findByText('Existing task')).toBeTruthy()
  })

  it('adds and deletes a task', async () => {
    getTasks.mockResolvedValue([])
    createTask.mockResolvedValue({ id: 2, title: 'New task' })
    deleteTask.mockResolvedValue()
    render(<App />)
    await screen.findByText('No tasks available.')

    fireEvent.change(screen.getByPlaceholderText('Enter task...'), {
      target: { value: 'New task' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('New task')).toBeTruthy()
    expect(createTask).toHaveBeenCalledWith({ title: 'New task' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('New task')).toBeNull())
    expect(deleteTask).toHaveBeenCalledWith(2)
  })

  it('handles a failed fetch without staying in the loading state', async () => {
    const error = new Error('Network unavailable')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    getTasks.mockRejectedValue(error)
    try {
      render(<App />)
      expect(await screen.findByText('No tasks available.')).toBeTruthy()
      expect(log).toHaveBeenCalledWith(error)
    } finally {
      log.mockRestore()
    }
  })

  it('ignores a fetch that finishes after unmount', async () => {
    let resolve
    getTasks.mockReturnValue(new Promise((done) => { resolve = done }))
    const { unmount } = render(<App />)
    unmount()
    await act(async () => resolve([]))
  })

  it('does not submit a blank title', async () => {
    getTasks.mockResolvedValue([])
    render(<App />)
    await screen.findByText('No tasks available.')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(createTask).not.toHaveBeenCalled()
  })
})
