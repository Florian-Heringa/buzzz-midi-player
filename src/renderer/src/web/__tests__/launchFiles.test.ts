import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLaunchFiles } from '../launchFiles'

afterEach(() => vi.restoreAllMocks())

describe('createLaunchFiles', () => {
  it('gives take() a file that arrived before the app asked', async () => {
    const files = createLaunchFiles<string>(50)
    files.push(Promise.resolve('song.mid'))
    expect(await files.take()).toBe('song.mid')
  })

  it('gives take() a file that arrives while it waits', async () => {
    const files = createLaunchFiles<string>(1000)
    const taken = files.take()
    files.push(Promise.resolve('song.mid'))
    expect(await taken).toBe('song.mid')
  })

  it('returns null when no file arrives in time', async () => {
    const files = createLaunchFiles<string>(10)
    expect(await files.take()).toBeNull()
  })

  it('returns the launch file only once', async () => {
    const files = createLaunchFiles<string>(10)
    files.push(Promise.resolve('song.mid'))
    expect(await files.take()).toBe('song.mid')
    expect(await files.take()).toBeNull()
  })

  it('sends later files to the listeners, not to take()', async () => {
    const files = createLaunchFiles<string>(10)
    const opened: string[] = []
    expect(await files.take()).toBeNull()
    files.subscribe((file) => opened.push(file))
    files.push(Promise.resolve('second.mid'))
    await Promise.resolve()
    await Promise.resolve()
    expect(opened).toEqual(['second.mid'])
  })

  it('keeps a file that arrives between listeners for the next one', async () => {
    const files = createLaunchFiles<string>(10)
    await files.take()
    files.subscribe(() => {})() // unsubscribed again, as StrictMode does
    files.push(Promise.resolve('song.mid'))
    const opened: string[] = []
    files.subscribe((file) => opened.push(file))
    await Promise.resolve()
    await Promise.resolve()
    expect(opened).toEqual(['song.mid'])
  })

  it('opens nothing when reading the launch file fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const files = createLaunchFiles<string>(10)
    files.push(Promise.reject(new Error('gone')))
    expect(await files.take()).toBeNull()
  })
})
