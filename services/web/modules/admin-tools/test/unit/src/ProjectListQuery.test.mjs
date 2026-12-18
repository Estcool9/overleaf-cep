import { describe, expect, it } from 'vitest'
import { buildProjectQuery } from '../../../app/src/ProjectListQuery.mjs'

const USER_A = 'aaaaaaaaaaaaaaaaaaaaaaaa'
const USER_B = 'bbbbbbbbbbbbbbbbbbbbbbbb'
const YEAR_AGO = new Date('2025-12-17T00:00:00.000Z')
const OWNED_PROJECTS = {
  filter: 'owned',
  search: '',
  sort: { by: 'lastUpdated', order: 'desc' },
  page: { size: 20, number: 1 },
}

describe('ProjectListQuery ownership isolation', () => {
  it('limits user A project queries to projects owned by A', () => {
    const query = buildProjectQuery(OWNED_PROJECTS, USER_A, YEAR_AGO)

    expect(query.owner_ref).toBe(USER_A)
    expect(query.owner_ref).not.toBe(USER_B)
  })

  it('limits user B project queries to projects owned by B', () => {
    const query = buildProjectQuery(OWNED_PROJECTS, USER_B, YEAR_AGO)

    expect(query.owner_ref).toBe(USER_B)
    expect(query.owner_ref).not.toBe(USER_A)
  })

  it('keeps deleted-project queries scoped to the requested owner', () => {
    const query = buildProjectQuery(
      { ...OWNED_PROJECTS, filter: 'deleted' },
      USER_A,
      YEAR_AGO
    )

    expect(query['project.owner_ref']).toBe(USER_A)
    expect(query['project.owner_ref']).not.toBe(USER_B)
  })
})
