import { Timestamp } from 'firebase/firestore';

/**
 * Security test specification verifying the "Dirty Dozen" adversarial payloads
 * against Firestore Security Rules (runnable with @firebase/rules-unit-testing
 * in an emulator environment).
 */
export interface SecurityTestCase {
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

const fakeServerTime = Timestamp.now();

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    name: '1. Unauthenticated read on user workspace',
    actorUid: null,
    emailVerified: false,
    path: 'users/alice',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email user creating workspace',
    actorUid: 'alice',
    emailVerified: false,
    path: 'users/alice',
    operation: 'create',
    payload: { ownerId: 'alice', accountEmail: 'alice@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user read on chat history',
    actorUid: 'bob',
    emailVerified: true,
    path: 'users/alice/chatMessages/msg-1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-user list enumeration on /users',
    actorUid: 'bob',
    emailVerified: true,
    path: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Identity spoofing (ownerId mismatch) on task create',
    actorUid: 'bob',
    emailVerified: true,
    path: 'users/bob/toDoTasks/t-1',
    operation: 'create',
    payload: {
      id: 't-1',
      ownerId: 'alice',
      title: 'Spoofed task',
      completed: false,
      category: 'Study',
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow field injection (isAdmin: true) on workspace create',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice',
    operation: 'create',
    payload: {
      ownerId: 'alice',
      accountEmail: 'alice@example.com',
      displayName: 'Alice',
      isPremiumX: false,
      activeGoalText: 'Study',
      archetype: 'standard',
      welcomeMessage: 'Hi',
      primaryColor: '#a78bfa',
      themeStyle: 'fluid-cosmic',
      enabledModules: ['todos'],
      aiInsight: 'Ready',
      personalizedQuote: 'Focus',
      isAdmin: true,
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. ID poisoning with invalid characters',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice/backlogTasks/bad.id$123',
    operation: 'create',
    payload: {
      id: 'bad.id$123',
      ownerId: 'alice',
      title: 'Test',
      priority: 'high',
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Client-forged past timestamp on create',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice/deadlineTasks/d-1',
    operation: 'create',
    payload: {
      id: 'd-1',
      ownerId: 'alice',
      title: 'Forged time',
      dueDate: 'Tomorrow',
      intensity: 'high',
      completed: false,
      createdAt: Timestamp.fromMillis(1000),
      updatedAt: Timestamp.fromMillis(1000),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Immutable ownerId mutation on update',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice/toDoTasks/t-1',
    operation: 'update',
    payload: {
      ownerId: 'bob',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Out-of-bounds hour (99) on scheduledTasks update',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice/scheduledTasks/s-1',
    operation: 'update',
    payload: {
      hour: 99,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized text (>25000 chars) on chatMessages create',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice/chatMessages/msg-99',
    operation: 'create',
    payload: {
      id: 'msg-99',
      ownerId: 'alice',
      sender: 'user',
      text: 'x'.repeat(25001),
      timestamp: Date.now(),
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Orphaned subcollection write without parent /users/{userId}',
    actorUid: 'newuser',
    emailVerified: true,
    path: 'users/newuser/events/e-1',
    operation: 'create',
    payload: {
      id: 'e-1',
      ownerId: 'newuser',
      title: 'Orphan',
      date: '2026-12-20',
      description: 'Should fail if parent doc missing',
      evaluatedScope: 'Work',
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Self-upgrade isPro: true on user workspace create',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice',
    operation: 'create',
    payload: {
      ownerId: 'alice',
      accountEmail: 'alice@example.com',
      displayName: 'Alice',
      isPremiumX: false,
      isPro: true,
      activeGoalText: 'Study',
      archetype: 'standard',
      welcomeMessage: 'Hi',
      primaryColor: '#a78bfa',
      themeStyle: 'fluid-cosmic',
      enabledModules: ['todos'],
      aiInsight: 'Ready',
      personalizedQuote: 'Focus',
      createdAt: fakeServerTime,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Self-upgrade isPro: true on user workspace update',
    actorUid: 'alice',
    emailVerified: true,
    path: 'users/alice',
    operation: 'update',
    payload: {
      isPro: true,
      updatedAt: fakeServerTime,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Listing /waitlist collection across users',
    actorUid: 'bob',
    emailVerified: true,
    path: 'waitlist',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
];
