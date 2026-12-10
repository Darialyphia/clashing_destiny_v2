<script setup lang="ts">
import UnauthenticatedHeader from '@/UnauthenticatedHeader.vue';

definePage({
  name: 'PrivacyPolicy',
  path: '/privacy'
});
</script>

<template>
  <div class="privacy-page">
    <UnauthenticatedHeader />
    <main class="fancy-scrollbar">
      <article class="surface">
        <h1>Privacy policy</h1>
        <p class="updated">Last updated: December 10, 2026</p>

        <section>
          <h2>What we store</h2>
          <ul>
            <li>
              <strong>Your account:</strong>
              your email address, your username, and your password, stored only
              as a one-way hash we can't read back.
            </li>
            <li>
              <strong>Your game data:</strong>
              your card collection, decks and booster packs, your gold, gems and
              crafting shards with the history of what you earned and spent,
              your games, results and rating, and your tutorial progress.
            </li>
            <li>
              <strong>Your social data:</strong>
              your friends and friend requests, the messages you exchange with
              them, your challenges, and the lobbies and matchmaking queues you
              join.
            </li>
            <li>
              <strong>Your settings</strong>
              , such as the sound volume.
            </li>
            <li>
              <strong>Your sign-ins:</strong>
              one session per device you sign in on. Your browser keeps its
              session's id in its local storage. We use no cookies, ads or
              tracking.
            </li>
          </ul>
          <p>We use this data only to run your account and the game.</p>
        </section>

        <section>
          <h2>What other players see</h2>
          <p>
            Other players see your username and your profile, and your opponents
            see the games you played against them. Only your friends see your
            match history and can message or challenge you.
          </p>
        </section>

        <section>
          <h2>Services that handle your data</h2>
          <ul>
            <li>
              <strong>Convex</strong>
              hosts our database and our servers.
            </li>
            <li>
              <strong>Vercel</strong>
              hosts this website.
            </li>
            <li>
              <strong>Stripe</strong>
              processes gem purchases. It receives your email address and
              username with each payment. We never see your card details.
            </li>
            <li>
              <strong>Resend</strong>
              sends our emails, such as password reset links. We delete our copy
              of each email after a week.
            </li>
          </ul>
        </section>

        <section>
          <h2>Deleting your account</h2>
          <p>
            Open the settings from the main menu, then choose
            <strong>Delete account</strong>
            and enter your password. This deletes your email address, username,
            password, game data, social data, settings and sign-ins right away,
            and signs you out of every device. Your email address and username
            can then be used for a new account.
          </p>
          <p>What remains:</p>
          <ul>
            <li>
              Your past games stay in your opponents' match history, with their
              result and factions, shown as played by a "Deleted player".
              Nothing in them identifies you.
            </li>
            <li>
              Stripe keeps the records of your payments, as accounting law
              requires. We ask it to delete your email address and name.
            </li>
            <li>
              Our copies of the emails we sent you, such as password reset
              links, are deleted when they are a week old.
            </li>
          </ul>
        </section>
      </article>
    </main>
  </div>
</template>

<style scoped lang="postcss">
.privacy-page {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr;
}

main {
  overflow-y: auto;
  padding: var(--size-7) var(--size-4);
}

article {
  max-width: var(--size-content-3);
  margin-inline: auto;
  padding: var(--size-7);
  display: flex;
  flex-direction: column;
  gap: var(--size-6);
  line-height: 1.6;
}

h1 {
  font-family: 'Cinzel Decorative', serif;
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-7);
}

h2 {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-6);
  color: var(--orange-2);
  margin-block-end: var(--size-2);
}

.updated {
  color: var(--gray-4);
}

ul {
  list-style: disc;
  padding-inline-start: var(--size-5);
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

section > p + ul,
section > ul + p,
section > p + p {
  margin-block-start: var(--size-3);
}
</style>
