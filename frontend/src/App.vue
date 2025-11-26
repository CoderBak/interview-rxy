<template>
  <a-config-provider>
    <a-layout class="app-layout">
      <a-layout-header class="header">
        <div class="logo">
          <a-typography-title :level="3" style="color: white; margin: 0;">
            <MessageOutlined /> AI 访谈系统
          </a-typography-title>
        </div>
        <div class="header-right">
          <a-space>
            <a-button type="text" style="color: white" @click="showAbout">
              <template #icon>
                <InfoCircleOutlined />
              </template>
              关于
            </a-button>
          </a-space>
        </div>
      </a-layout-header>
      <a-layout-content class="content">
        <transition name="fade" mode="out-in">
          <router-view class="router-view-content" />
        </transition>
      </a-layout-content>
      <a-layout-footer class="footer">
        AI 访谈系统 ©{{ new Date().getFullYear() }} 基于 Vue 和 Ant Design 开发
      </a-layout-footer>
    </a-layout>
  </a-config-provider>
</template>

<script setup>
import { message } from 'ant-design-vue'
import { MessageOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'

const showAbout = () => {
  message.info('AI 访谈系统 - 由人工智能驱动的专业访谈平台')
}
</script>

<style>
.app-layout {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  flex-shrink: 0;
}

.logo {
  display: flex;
  align-items: center;
}

.header-right {
  display: flex;
  align-items: center;
}

.content {
  flex: 1;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  background: #f0f2f5;
  padding: 24px;
  display: flex;
  flex-direction: column;
  min-height: 0; /* Important for Firefox */
}

.router-view-content {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
}

.footer {
  text-align: center;
  flex-shrink: 0;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Global styles */
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
}

html, body, #app {
  height: 100%;
}

#app {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
    'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol',
    'Noto Color Emoji';
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
</style>
