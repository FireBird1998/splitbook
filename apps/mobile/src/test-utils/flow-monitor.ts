import { afterEach } from 'vitest';
import { createMobileController, type MobileController } from '../data/mobile-controller';
import {
  expenseTransitions,
  settlementTransitions,
  creationTransitions,
  leaveTransitions,
  memberRoleTransitions,
  memberRemovalTransitions,
  stepDownTransitions,
  notificationTransitions,
  notificationOpeningTransitions,
  headerSettingsTransitions,
  groupEditTransitions,
  profileTransitions,
  currencyAdminTransitions,
  inviteTransitions,
  homeInvitationTransitions,
  groupArchiveTransitions,
  tagDeletionTransitions,
} from '../data/flow-transitions';

const tables = {
  expense: expenseTransitions,
  settlement: settlementTransitions,
  creation: creationTransitions,
  leave: leaveTransitions,
  memberRole: memberRoleTransitions,
  memberRemoval: memberRemovalTransitions,
  stepDown: stepDownTransitions,
  notifications: notificationTransitions,
  notificationOpening: notificationOpeningTransitions,
  groupEdit: groupEditTransitions,
  profile: profileTransitions,
  currencyAdmin: currencyAdminTransitions,
  invite: inviteTransitions,
  homeInvitations: homeInvitationTransitions,
  groupArchive: groupArchiveTransitions,
};
const monitored = new Set<ReturnType<typeof monitorFlows>>();

/** Observe only public snapshots, wrapping the commands that authorize writes. Violations
 * remain recorded even if a subscriber exception would be caught by a request handler. */
export function monitorFlows(controller: MobileController) {
  let previous = controller.getSnapshot();
  let saves = 0,
    leaves = 0,
    roleChanges = 0,
    removals = 0,
    stepDowns = 0,
    currencyWrites = 0,
    invitations = 0,
    renewals = 0,
    answers = 0,
    archives = 0,
    tagWrites = 0;
  const violations: string[] = [];
  for (const command of [
    'saveExpense',
    'keepExpenseAsSharedDraft',
    'deleteExpense',
    'deleteExpenseAndClose',
    'recordSettlement',
    'createGroup',
    'leaveGroup',
  ] as const) {
    const original = controller[command];
    controller[command] = async () => {
      if (command === 'leaveGroup') leaves++;
      else saves++;
      try {
        return await original();
      } finally {
        if (command === 'leaveGroup') leaves--;
        else saves--;
      }
    };
  }
  const changeMemberRole = controller.changeMemberRole;
  controller.changeMemberRole = async (...args) => {
    roleChanges++;
    try {
      return await changeMemberRole(...args);
    } finally {
      roleChanges--;
    }
  };
  const removeMember = controller.removeMember;
  controller.removeMember = async () => {
    removals++;
    try {
      return await removeMember();
    } finally {
      removals--;
    }
  };
  const stepDown = controller.stepDown;
  controller.stepDown = async () => {
    stepDowns++;
    try {
      return await stepDown();
    } finally {
      stepDowns--;
    }
  };
  const saveGroupEdit = controller.saveGroupEdit;
  controller.saveGroupEdit = async () => {
    saves++;
    try {
      return await saveGroupEdit();
    } finally {
      saves--;
    }
  };
  for (const command of ['removeCurrency', 'changeMainCurrency'] as const) {
    const original = controller[command];
    controller[command] = async () => {
      currencyWrites++;
      try {
        return await original();
      } finally {
        currencyWrites--;
      }
    };
  }
  const sendInvitation = controller.sendInvitation;
  controller.sendInvitation = async () => {
    invitations++;
    try {
      return await sendInvitation();
    } finally {
      invitations--;
    }
  };
  const makeNewInviteLink = controller.makeNewInviteLink;
  controller.makeNewInviteLink = async () => {
    renewals++;
    try {
      return await makeNewInviteLink();
    } finally {
      renewals--;
    }
  };
  const answerInvitation = controller.answerInvitation;
  controller.answerInvitation = async (...args) => {
    answers++;
    try {
      return await answerInvitation(...args);
    } finally {
      answers--;
    }
  };
  const archiveGroup = controller.archiveGroup;
  controller.archiveGroup = async () => {
    archives++;
    try {
      return await archiveGroup();
    } finally {
      archives--;
    }
  };
  const saveHeader = controller.saveHeader;
  controller.saveHeader = async () => {
    saves++;
    try {
      return await saveHeader();
    } finally {
      saves--;
    }
  };
  const saveProfile = controller.saveProfile;
  controller.saveProfile = async () => {
    saves++;
    try {
      return await saveProfile();
    } finally {
      saves--;
    }
  };
  // A Tag's Delete is sent only by its manager's explicit commands (#1310).
  const manageTags = controller.manageTags;
  controller.manageTags = (...args) => {
    const manager = manageTags(...args);
    for (const command of ['submit', 'retry', 'archiveInstead'] as const) {
      const original = manager[command];
      manager[command] = async () => {
        tagWrites++;
        try {
          return await original();
        } finally {
          tagWrites--;
        }
      };
    }
    return manager;
  };
  const stop = controller.subscribe(() => {
    const next = controller.getSnapshot();
    for (const flow of [
      'expense',
      'settlement',
      'creation',
      'leave',
      'memberRole',
      'memberRemoval',
      'stepDown',
      'notifications',
      'notificationOpening',
      'groupEdit',
      'profile',
      'currencyAdmin',
      'invite',
      'homeInvitations',
      'groupArchive',
    ] as const) {
      const from = previous[flow].status,
        to = next[flow].status;
      if (from === to) continue;
      const table: Readonly<Record<string, readonly string[]>> = tables[flow];
      if (!table[from]?.includes(to)) violations.push(`${flow}: undeclared ${from} → ${to}`);
      if (to === 'saving' && !saves)
        violations.push(`${flow}: saving without an explicit save command`);
      if (to === 'leaving' && !leaves) violations.push('leave: leaving without leaveGroup');
      if (to === 'changing' && !roleChanges)
        violations.push('memberRole: changing without changeMemberRole');
      if (to === 'removing' && !removals)
        violations.push('memberRemoval: removing without removeMember');
      if (to === 'stepping' && !stepDowns) violations.push('stepDown: stepping without stepDown');
      if (flow === 'currencyAdmin' && to === 'sending' && !currencyWrites)
        violations.push('currencyAdmin: sending without removeCurrency or changeMainCurrency');
      if (flow === 'invite' && to === 'sending' && !invitations)
        violations.push('invite: sending without sendInvitation');
      if (flow === 'invite' && to === 'renewing' && !renewals)
        violations.push('invite: renewing without makeNewInviteLink');
      if (flow === 'homeInvitations' && to !== 'idle' && !answers)
        violations.push(`homeInvitations: ${to} without answerInvitation`);
      if (to === 'archiving' && !archives)
        violations.push('groupArchive: archiving without archiveGroup');
    }
    const deletionFrom = previous.tagManager.deletion,
      deletionTo = next.tagManager.deletion;
    if (deletionFrom !== deletionTo) {
      const table: Readonly<Record<string, readonly string[]>> = tagDeletionTransitions;
      if (!table[deletionFrom]?.includes(deletionTo))
        violations.push(`tagDeletion: undeclared ${deletionFrom} → ${deletionTo}`);
      if (deletionTo === 'deleting' && !tagWrites)
        violations.push('tagDeletion: deleting without an explicit Tag command');
    }
    const headerFrom = previous.headerSettings?.status,
      headerTo = next.headerSettings?.status;
    if (headerFrom && headerTo && headerFrom !== headerTo) {
      const table: Readonly<Record<string, readonly string[]>> = headerSettingsTransitions;
      if (!table[headerFrom]?.includes(headerTo))
        violations.push(`headerSettings: undeclared ${headerFrom} → ${headerTo}`);
      if (headerTo === 'saving' && !saves)
        violations.push('headerSettings: saving without an explicit save command');
    }
    previous = next;
  });
  return {
    stop,
    assertValid() {
      if (violations.length) throw new Error([...new Set(violations)].join('\n'));
    },
  };
}

export function createCheckedMobileController(...args: Parameters<typeof createMobileController>) {
  const controller = createMobileController(...args);
  monitored.add(monitorFlows(controller));
  return controller;
}

afterEach(() => {
  const checks = [...monitored];
  monitored.clear();
  for (const check of checks) check.stop();
  for (const check of checks) check.assertValid();
});
