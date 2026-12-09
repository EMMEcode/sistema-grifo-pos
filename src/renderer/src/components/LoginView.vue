<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { Usuario } from '../types/pos'

const emit = defineEmits<{
  (e: 'authenticated', usuario: Usuario): void
}>()

const { t } = useI18n()
const username = ref<string>('')
const password = ref<string>('')
const errorMsg = ref<string>('')

const handleLogin = async (): Promise<void> => {
  errorMsg.value = ''

  if (!username.value.trim() || !password.value) {
    errorMsg.value = t.value.login.requiredFields
    return
  }

  const user = await posService.login(username.value.trim(), password.value)
  if (!user) {
    password.value = ''
    errorMsg.value = t.value.login.invalidCredentials
    return
  }

  password.value = ''
  emit('authenticated', user)
}
</script>

<template>
  <section class="login-card">
    <h2>{{ t.login.heading }}</h2>
    <p class="subtitle">{{ t.login.subtitle }}</p>

    <form class="login-form" autocomplete="off" @submit.prevent="handleLogin">
      <label for="user-input">{{ t.login.userLabel }}</label>
      <input
        id="user-input"
        v-model="username"
        type="text"
        autocomplete="username"
        :placeholder="t.login.userPlaceholder"
      />

      <label for="password-input">{{ t.login.passwordLabel }}</label>
      <input
        id="password-input"
        v-model="password"
        type="password"
        autocomplete="current-password"
        :placeholder="t.login.passwordPlaceholder"
      />

      <p v-if="errorMsg" class="error-text">{{ errorMsg }}</p>
      <button type="submit" class="btn-primary">{{ t.login.submit }}</button>
    </form>
  </section>
</template>
