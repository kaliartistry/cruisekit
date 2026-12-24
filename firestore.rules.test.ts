import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  limit,
  query,
  where,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const PROJECT_ID = "cruisekit-app-test";
const ALICE = "alice-uid";
const BOB = "bob-uid";
const CAROL = "carol-uid";
const ADMIN = "admin-uid";
const GROUP_ID = "g1";

let env: RulesTestEnvironment;

function validUserDoc() {
  return {
    displayName: "Alice",
    email: "alice@example.com",
    photoURL: "https://example.com/a.png",
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  };
}

function validSavedDeal() {
  return {
    cruiseLineId: "carnival",
    shipName: "Carnival Vista",
    duration: 7,
    departurePort: "Miami",
    ports: ["Cozumel", "Roatán"],
    fromPrice: 599,
    departureDate: "2026-09-12",
    itineraryTitle: "Western Caribbean",
    cruiseLine: "Carnival",
    imageUrl: "https://example.com/ship.jpg",
    bookingUrl: "https://example.com/book",
    savedAt: new Date().toISOString(),
  };
}

function validSavedCruise() {
  return {
    source: "web",
    version: "test",
    updatedAt: serverTimestamp(),
    confirmedAt: new Date().toISOString(),
    cabinType: "balcony",
    importState: "saved",
    calculatorSnapshot: {
      version: "1",
      travelers: { adults: 2, children: 0 },
      cabinType: "balcony",
      duration: 7,
      region: "caribbean",
      selectedAddOns: ["wifi"],
      estimate: {
        advertisedFare: 1200,
        estimatedTotal: 2100,
        totalAdditional: 900,
      },
    },
    attribution: {
      firstTouch: {
        sourceType: "calculator",
        landingContext: "cruise_line",
      },
      convertingTouch: {
        sourceType: "calculator",
        landingContext: "cruise_line",
      },
    },
    sailing: {
      id: "web-cruise-1",
      cruiseLineId: "carnival",
      shipName: "Carnival Celebration",
      departureDate: "2026-08-02",
      returnDate: "2026-08-09",
      duration: 7,
      departurePort: "Miami",
      region: "eastern",
      itinerary: [{ day: 1, type: "departure", portName: "Miami" }],
    },
    confirmedItinerary: [
      { day: 1, type: "departure", portName: "Miami" },
    ],
  };
}

function validLeadRequest(uid = ALICE) {
  return {
    createdAt: serverTimestamp(),
    status: "new",
    sourcePlatform: "mobile",
    sourceSurface: "deal_handoff_sheet",
    requesterUid: uid,
    requesterIsAnonymous: true,
    contactName: "Alice Traveler",
    contactEmail: "alice@example.com",
    contactPhone: "555-123-4567",
    note: "Looking for a balcony cabin and current total price.",
    dealId: "carnival-vista-20260912",
    cruiseLineId: "carnival",
    cruiseLine: "Carnival",
    shipName: "Carnival Vista",
    itineraryTitle: "Western Caribbean",
    departureDate: "2026-09-12",
    fromPrice: 599,
    currency: "USD",
    lastVerified: "2026-05-16",
    bookingUrl: "https://example.com/book",
  };
}

async function grantAdmin(uid = ADMIN) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "adminUsers", uid), {
      createdAt: serverTimestamp(),
      email: "kali@example.com",
    });
  });
}

async function seedLeadRequest(id = "lead1", uid = ALICE) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(
      doc(ctx.firestore(), "dealLeadRequests", id),
      validLeadRequest(uid),
    );
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8181,
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe("users/{uid}", () => {
  it("denies unauthed read", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users", ALICE)));
  });

  it("allows owner to create with valid fields", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(db, "users", ALICE), validUserDoc()));
  });

  it("denies create with extra junk field", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      setDoc(doc(db, "users", ALICE), { ...validUserDoc(), isAdmin: true }),
    );
  });

  it("allows owner to read own doc", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE), validUserDoc());
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(getDoc(doc(db, "users", ALICE)));
  });

  it("allows owner to update lastLoginAt", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE), validUserDoc());
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "users", ALICE), { lastLoginAt: serverTimestamp() }),
    );
  });

  it("denies update that touches createdAt", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE), validUserDoc());
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      updateDoc(doc(db, "users", ALICE), { createdAt: serverTimestamp() }),
    );
  });

  it("denies cross-user read", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", BOB), validUserDoc());
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(getDoc(doc(db, "users", BOB)));
  });

  it("denies cross-user write", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(setDoc(doc(db, "users", BOB), validUserDoc()));
  });

  it("denies owner deleting own doc", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE), validUserDoc());
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(deleteDoc(doc(db, "users", ALICE)));
  });
});

describe("users/{uid}/savedDeals/{dealId}", () => {
  it("denies unauthed read", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users", ALICE, "savedDeals", "d1")));
  });

  it("allows owner to create a valid saved deal", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      setDoc(doc(db, "users", ALICE, "savedDeals", "d1"), validSavedDeal()),
    );
  });

  it("allows owner to read own saved deal", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "users", ALICE, "savedDeals", "d1"),
        validSavedDeal(),
      );
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(getDoc(doc(db, "users", ALICE, "savedDeals", "d1")));
  });

  it("allows owner to delete own saved deal", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "users", ALICE, "savedDeals", "d1"),
        validSavedDeal(),
      );
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      deleteDoc(doc(db, "users", ALICE, "savedDeals", "d1")),
    );
  });

  it("denies non-owner read", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "users", BOB, "savedDeals", "d1"),
        validSavedDeal(),
      );
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(getDoc(doc(db, "users", BOB, "savedDeals", "d1")));
  });

  it("denies non-owner write", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      setDoc(doc(db, "users", BOB, "savedDeals", "d1"), validSavedDeal()),
    );
  });
});

describe("users/{uid}/savedCruises/{cruiseId}", () => {
  it("denies unauthed read", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(
      getDoc(doc(db, "users", ALICE, "savedCruises", "active")),
    );
  });

  it("allows owner to create and read the active saved cruise", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    const cruiseRef = doc(db, "users", ALICE, "savedCruises", "active");
    await assertSucceeds(setDoc(cruiseRef, validSavedCruise()));
    await assertSucceeds(getDoc(cruiseRef));
  });

  it("denies non-owner read and write", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "users", BOB, "savedCruises", "active"),
        validSavedCruise(),
      );
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(getDoc(doc(db, "users", BOB, "savedCruises", "active")));
    await assertFails(
      setDoc(
        doc(db, "users", BOB, "savedCruises", "active"),
        validSavedCruise(),
      ),
    );
  });

  it("denies non-active ids and invalid payloads", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      setDoc(
        doc(db, "users", ALICE, "savedCruises", "future"),
        validSavedCruise(),
      ),
    );
    await assertFails(
      setDoc(doc(db, "users", ALICE, "savedCruises", "active"), {
        ...validSavedCruise(),
        adminOnly: true,
      }),
    );
    await assertFails(
      setDoc(doc(db, "users", ALICE, "savedCruises", "active"), {
        ...validSavedCruise(),
        importState: "claimed-by-someone-else",
      }),
    );
  });
});

describe("default deny", () => {
  it("denies authed read of arbitrary collection", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(getDoc(doc(db, "randomCollection", "foo")));
  });
});

describe("adminUsers/{uid}", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "adminUsers", ADMIN), { active: true });
    });
  });

  it("denies unauthed, other-user and list reads", async () => {
    const unauthed = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(unauthed, "adminUsers", ADMIN)));
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(getDoc(doc(bob, "adminUsers", ADMIN)));
    await assertFails(getDocs(collection(bob, "adminUsers")));
  });

  it("allows an admin to read only their own marker", async () => {
    const db = env.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(getDoc(doc(db, "adminUsers", ADMIN)));
    await assertFails(getDoc(doc(db, "adminUsers", BOB)));
  });

  it("denies client writes, including self-granting", async () => {
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(
      setDoc(doc(bob, "adminUsers", BOB), { active: true }),
    );
    const admin = env.authenticatedContext(ADMIN).firestore();
    await assertFails(deleteDoc(doc(admin, "adminUsers", ADMIN)));
  });
});

describe("dealLeadRequests/{requestId}", () => {
  it("denies new lead requests after the personal-help offer is retired", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      addDoc(collection(db, "dealLeadRequests"), validLeadRequest(ALICE)),
    );
    const signedOutDb = env.unauthenticatedContext().firestore();
    await assertFails(
      addDoc(
        collection(signedOutDb, "dealLeadRequests"),
        validLeadRequest(ALICE),
      ),
    );
  });

  it("denies client reads of lead requests", async () => {
    await seedLeadRequest();
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(getDoc(doc(db, "dealLeadRequests", "lead1")));
  });

  it("denies client updates and deletes", async () => {
    await seedLeadRequest();
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      updateDoc(doc(db, "dealLeadRequests", "lead1"), { status: "contacted" }),
    );
    await assertFails(deleteDoc(doc(db, "dealLeadRequests", "lead1")));
  });

  it("allows an admin user to read the lead queue", async () => {
    await grantAdmin();
    await seedLeadRequest();
    const db = env.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(getDoc(doc(db, "dealLeadRequests", "lead1")));
    await assertSucceeds(getDocs(collection(db, "dealLeadRequests")));
  });

  it("allows an admin user to update operational lead status fields", async () => {
    await grantAdmin();
    await seedLeadRequest();
    const db = env.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "dealLeadRequests", "lead1"), {
        status: "contacted",
        internalNote: "Reached out by email.",
        updatedAt: serverTimestamp(),
        updatedBy: ADMIN,
        contactedAt: serverTimestamp(),
      }),
    );
  });

  it("denies admin updates to captured customer or deal fields", async () => {
    await grantAdmin();
    await seedLeadRequest();
    const db = env.authenticatedContext(ADMIN).firestore();
    await assertFails(
      updateDoc(doc(db, "dealLeadRequests", "lead1"), {
        contactEmail: "changed@example.com",
        updatedAt: serverTimestamp(),
        updatedBy: ADMIN,
      }),
    );
  });

  it("denies admin deleting lead requests", async () => {
    await grantAdmin();
    await seedLeadRequest();
    const db = env.authenticatedContext(ADMIN).firestore();
    await assertFails(deleteDoc(doc(db, "dealLeadRequests", "lead1")));
  });
});

// Helpers for the Flutter group tests.
function seedGroup(memberUids: string[], organizerId = ALICE) {
  return {
    name: "Test Group",
    organizerId,
    organizerName: "Alice",
    inviteCode: "ABC123",
    createdAt: serverTimestamp(),
    cruiseLineId: "carnival",
    shipName: "Carnival Vista",
    departureDate: "2026-09-12",
    memberUserIds: memberUids,
    members: memberUids.map((uid) => ({
      userId: uid,
      name: uid === organizerId ? "Alice" : "Member",
      role: uid === organizerId ? "organizer" : "member",
      joinedAt: new Date().toISOString(),
    })),
  };
}

async function seedGroupDoc(memberUids: string[], organizerId = ALICE) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(
      doc(ctx.firestore(), "groups", GROUP_ID),
      seedGroup(memberUids, organizerId),
    );
  });
}

// Written by the findGroupByInvite callable after it matches the invite code.
async function seedJoinPass(
  overrides: { groupId?: string; expiresAt?: Date } = {},
) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "groupJoinPasses", BOB), {
      groupId: GROUP_ID,
      expiresAt: new Date(Date.now() + 5 * 60_000),
      ...overrides,
    });
  });
}

type TestFirestore = ReturnType<
  ReturnType<RulesTestEnvironment["authenticatedContext"]>["firestore"]
>;

// The same write every released app makes after its invite lookup.
function selfJoin(db: TestFirestore, uid = BOB) {
  return updateDoc(doc(db, "groups", GROUP_ID), {
    memberUserIds: arrayUnion(uid),
    members: arrayUnion({
      userId: uid,
      name: "Guest",
      role: "member",
      joinedAt: new Date().toISOString(),
    }),
  });
}

// BOB as a signed-in account, and as the app's no-account sign-in.
const NON_MEMBERS: Array<[string, () => TestFirestore]> = [
  ["a signed-in non-member", () => env.authenticatedContext(BOB).firestore()],
  [
    "an anonymous non-member",
    () =>
      env
        .authenticatedContext(BOB, {
          firebase: { sign_in_provider: "anonymous" },
        })
        .firestore(),
  ],
];

describe("groups/{groupId}", () => {
  it("denies unauthed read", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "groups", GROUP_ID)));
  });

  it("allows a member to read the group", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(getDoc(doc(db, "groups", GROUP_ID)));
  });

  it("allows the organizer to read the group", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(getDoc(doc(db, "groups", GROUP_ID)));
  });

  it("allows a member to list only their own groups", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      getDocs(
        query(
          collection(db, "groups"),
          where("memberUserIds", "array-contains", BOB),
        ),
      ),
    );
    await assertFails(getDocs(collection(db, "groups")));
  });

  for (const [label, connect] of NON_MEMBERS) {
    it(`denies ${label} getting, listing or looking up a group`, async () => {
      await seedGroupDoc([ALICE]);
      const db = connect();
      await assertFails(getDoc(doc(db, "groups", GROUP_ID)));
      await assertFails(getDocs(collection(db, "groups")));
      await assertFails(getDocs(query(collection(db, "groups"), limit(1))));
      await assertFails(
        getDocs(
          query(
            collection(db, "groups"),
            where("inviteCode", "==", "ABC123"),
            limit(1),
          ),
        ),
      );
    });

    it(`denies ${label} joining without a join pass`, async () => {
      await seedGroupDoc([ALICE]);
      await assertFails(selfJoin(connect()));
    });

    it(`denies ${label} joining with a pass for another group`, async () => {
      await seedGroupDoc([ALICE]);
      await seedJoinPass({ groupId: "other-group" });
      await assertFails(selfJoin(connect()));
    });

    it(`denies ${label} joining with an expired pass`, async () => {
      await seedGroupDoc([ALICE]);
      await seedJoinPass({ expiresAt: new Date(Date.now() - 60_000) });
      await assertFails(selfJoin(connect()));
    });

    it(`allows ${label} to join with a current pass, then read the group`, async () => {
      await seedGroupDoc([ALICE]);
      await seedJoinPass();
      const db = connect();
      await assertSucceeds(selfJoin(db));
      await assertSucceeds(getDoc(doc(db, "groups", GROUP_ID)));
    });

    it(`denies ${label} reading or writing join passes`, async () => {
      await seedJoinPass();
      const pass = doc(connect(), "groupJoinPasses", BOB);
      await assertFails(getDoc(pass));
      await assertFails(
        setDoc(pass, {
          groupId: GROUP_ID,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      );
      await assertFails(deleteDoc(pass));
    });
  }

  it("denies using another user's join pass", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(CAROL).firestore();
    await assertFails(selfJoin(db, CAROL));
  });

  it("allows organizer to create a valid group", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      setDoc(doc(db, "groups", GROUP_ID), seedGroup([ALICE])),
    );
  });

  it("denies create where organizerId is not self", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      setDoc(doc(db, "groups", GROUP_ID), seedGroup([ALICE], BOB)),
    );
  });

  it("denies create when self is not in memberUserIds", async () => {
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      setDoc(doc(db, "groups", GROUP_ID), seedGroup([BOB], ALICE)),
    );
  });

  it("allows organizer to rename the group", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "groups", GROUP_ID), { name: "Renamed" }),
    );
  });

  it("denies organizer changing organizerId", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), { organizerId: BOB }),
    );
  });

  it("denies organizer changing inviteCode", async () => {
    await seedGroupDoc([ALICE]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), { inviteCode: "XYZ999" }),
    );
  });

  it("allows non-member with a join pass to self-join via arrayUnion", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayUnion(BOB),
        members: arrayUnion({
          userId: BOB,
          name: "Bob",
          role: "member",
          joinedAt: new Date().toISOString(),
        }),
      }),
    );
  });

  it("denies self-join with the organizer role", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayUnion(BOB),
        members: arrayUnion({
          userId: BOB,
          name: "Bob",
          role: "organizer",
          joinedAt: new Date().toISOString(),
        }),
      }),
    );
  });

  it("denies a user adding a different user to memberUserIds", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayUnion(CAROL),
      }),
    );
  });

  it("denies self-join that replaces existing members", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: [BOB, CAROL],
        members: [
          {
            userId: BOB,
            name: "Bob",
            role: "member",
            joinedAt: new Date().toISOString(),
          },
          {
            userId: CAROL,
            name: "Carol",
            role: "member",
            joinedAt: new Date().toISOString(),
          },
        ],
      }),
    );
  });

  it("denies self-join that mutates an existing member record", async () => {
    await seedGroupDoc([ALICE]);
    await seedJoinPass();
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: [ALICE, BOB],
        members: [
          {
            userId: ALICE,
            name: "Changed without consent",
            role: "organizer",
            joinedAt: new Date().toISOString(),
          },
          {
            userId: BOB,
            name: "Bob",
            role: "member",
            joinedAt: new Date().toISOString(),
          },
        ],
      }),
    );
  });

  it("allows member to self-leave", async () => {
    await seedGroupDoc([ALICE, BOB]);
    let memberObj: Record<string, unknown> | undefined;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), "groups", GROUP_ID));
      const data = snap.data() as { members: Array<Record<string, unknown>> };
      memberObj = data.members.find((m) => m.userId === BOB);
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayRemove(BOB),
        members: arrayRemove(memberObj!),
      }),
    );
  });

  it("denies non-organizer removing another member", async () => {
    await seedGroupDoc([ALICE, BOB, CAROL]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayRemove(CAROL),
      }),
    );
  });

  it("denies self-leave that substitutes another member", async () => {
    await seedGroupDoc([ALICE, BOB, CAROL]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: [ALICE, "replacement-user"],
        members: [
          {
            userId: ALICE,
            name: "Alice",
            role: "organizer",
            joinedAt: new Date().toISOString(),
          },
          {
            userId: "replacement-user",
            name: "Replacement",
            role: "member",
            joinedAt: new Date().toISOString(),
          },
        ],
      }),
    );
  });

  it("denies organizer self-leave that would orphan the group", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: [BOB],
        members: [
          {
            userId: BOB,
            name: "Member",
            role: "member",
            joinedAt: new Date().toISOString(),
          },
        ],
      }),
    );
  });

  it("allows organizer to remove another member", async () => {
    await seedGroupDoc([ALICE, BOB]);
    let memberObj: Record<string, unknown> | undefined;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), "groups", GROUP_ID));
      const data = snap.data() as { members: Array<Record<string, unknown>> };
      memberObj = data.members.find((m) => m.userId === BOB);
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      updateDoc(doc(db, "groups", GROUP_ID), {
        memberUserIds: arrayRemove(BOB),
        members: arrayRemove(memberObj!),
      }),
    );
  });

  it("denies anyone deleting the group doc", async () => {
    await seedGroupDoc([ALICE]);
    const db = env.authenticatedContext(ALICE).firestore();
    await assertFails(deleteDoc(doc(db, "groups", GROUP_ID)));
  });
});

describe("groups/{groupId}/locations/{userId}", () => {
  it("allows member to write own location", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      setDoc(
        doc(db, "groups", GROUP_ID, "locations", BOB),
        {
          lat: 25.7,
          lng: -80.2,
          whereabouts: "Pool deck",
          lastUpdated: serverTimestamp(),
        },
        { merge: true },
      ),
    );
  });

  it("denies member writing another member's location", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      setDoc(doc(db, "groups", GROUP_ID, "locations", ALICE), {
        lat: 0,
        lng: 0,
        lastUpdated: serverTimestamp(),
      }),
    );
  });

  it("denies non-member writing own location in a group", async () => {
    await seedGroupDoc([ALICE]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      setDoc(doc(db, "groups", GROUP_ID, "locations", BOB), {
        lat: 0,
        lng: 0,
        lastUpdated: serverTimestamp(),
      }),
    );
  });

  it("allows member to read another member's location", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "locations", ALICE),
        { lat: 1, lng: 1 },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      getDoc(doc(db, "groups", GROUP_ID, "locations", ALICE)),
    );
  });

  it("denies non-member reading any location in a group", async () => {
    await seedGroupDoc([ALICE]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "locations", ALICE),
        { lat: 1, lng: 1 },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      getDoc(doc(db, "groups", GROUP_ID, "locations", ALICE)),
    );
  });

  it("denies unauthed location read", async () => {
    await seedGroupDoc([ALICE]);
    const db = env.unauthenticatedContext().firestore();
    await assertFails(
      getDoc(doc(db, "groups", GROUP_ID, "locations", ALICE)),
    );
  });

  it("allows organizer to delete another member's location (kick)", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "locations", BOB),
        { lat: 1, lng: 1 },
      );
    });
    const db = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      deleteDoc(doc(db, "groups", GROUP_ID, "locations", BOB)),
    );
  });

  it("allows member to delete own location (leave)", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "locations", BOB),
        { lat: 1, lng: 1 },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      deleteDoc(doc(db, "groups", GROUP_ID, "locations", BOB)),
    );
  });
});

describe("groups/{groupId}/messages/{msgId}", () => {
  it("denies an anonymous non-member listing messages or locations", async () => {
    await seedGroupDoc([ALICE]);
    const db = NON_MEMBERS[1][1]();
    await assertFails(getDocs(collection(db, "groups", GROUP_ID, "messages")));
    await assertFails(getDocs(collection(db, "groups", GROUP_ID, "locations")));
  });

  it("allows member to send message with own senderId", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      addDoc(collection(db, "groups", GROUP_ID, "messages"), {
        senderId: BOB,
        senderName: "Bob",
        text: "hello crew",
        timestamp: serverTimestamp(),
      }),
    );
  });

  it("denies member sending message with someone else's senderId", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      addDoc(collection(db, "groups", GROUP_ID, "messages"), {
        senderId: ALICE,
        senderName: "Alice (spoofed)",
        text: "spoofed",
        timestamp: serverTimestamp(),
      }),
    );
  });

  it("denies non-member sending a message", async () => {
    await seedGroupDoc([ALICE]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      addDoc(collection(db, "groups", GROUP_ID, "messages"), {
        senderId: BOB,
        senderName: "Bob",
        text: "hi",
        timestamp: serverTimestamp(),
      }),
    );
  });

  it("denies messages with text longer than 5000 chars", async () => {
    await seedGroupDoc([ALICE, BOB]);
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      addDoc(collection(db, "groups", GROUP_ID, "messages"), {
        senderId: BOB,
        senderName: "Bob",
        text: "x".repeat(5001),
        timestamp: serverTimestamp(),
      }),
    );
  });

  it("allows member to read messages", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "messages", "m1"),
        { senderId: ALICE, senderName: "Alice", text: "hi", timestamp: new Date() },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertSucceeds(
      getDoc(doc(db, "groups", GROUP_ID, "messages", "m1")),
    );
  });

  it("denies non-member reading messages", async () => {
    await seedGroupDoc([ALICE]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "messages", "m1"),
        { senderId: ALICE, senderName: "Alice", text: "hi", timestamp: new Date() },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      getDoc(doc(db, "groups", GROUP_ID, "messages", "m1")),
    );
  });

  it("denies updating an existing message", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "messages", "m1"),
        { senderId: BOB, senderName: "Bob", text: "hi", timestamp: new Date() },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      updateDoc(doc(db, "groups", GROUP_ID, "messages", "m1"), {
        text: "edited",
      }),
    );
  });

  it("denies deleting an existing message", async () => {
    await seedGroupDoc([ALICE, BOB]);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "groups", GROUP_ID, "messages", "m1"),
        { senderId: BOB, senderName: "Bob", text: "hi", timestamp: new Date() },
      );
    });
    const db = env.authenticatedContext(BOB).firestore();
    await assertFails(
      deleteDoc(doc(db, "groups", GROUP_ID, "messages", "m1")),
    );
  });
});
