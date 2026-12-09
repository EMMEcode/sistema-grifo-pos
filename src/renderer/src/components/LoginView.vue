<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { Usuario } from '../types/pos'

const emit = defineEmits<{
  (e: 'authenticated', usuario: Usuario): void
}>()

const { t } = useI18n()
const pin = ref<string>('')
const errorMsg = ref<string>('')

const handleLogin = async (): Promise<void> => {
  errorMsg.value = ''
  const user = await posService.login(pin.value.trim())
  if (!user) {
    errorMsg.value = t.value.login.invalidPin
    return
  }
  emit('authenticated', user)
}
</script>

<template>
  <section class="login-card">
    <h2>{{ t.login.heading }}</h2>
    <p class="subtitle">{{ t.login.subtitle }}</p>

    <form class="login-form" @submit.prevent="handleLogin">
      <label for="pin-input">{{ t.login.pinLabel }}</label>
      <input
        id="pin-input"
        v-model="pin"
        type="password"
        maxlength="6"
        :placeholder="t.login.pinPlaceholder"
      />
      <p v-if="errorMsg" class="error-text">{{ errorMsg }}</p>
      <button type="submit" class="btn-primary">{{ t.login.submit }}</button>
    </form>
  </section>
</template>
