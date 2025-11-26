import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/Home.vue'
import CreateTopicView from '../views/CreateTopic.vue'
import InterviewView from '../views/Interview.vue'
import SummaryView from '../views/Summary.vue'
import TTSTestView from '../views/TTSTest.vue'

const routes = [
  {
    path: '/',
    name: 'home',
    component: HomeView
  },
  {
    path: '/create-topic',
    name: 'createTopic',
    component: CreateTopicView
  },
  {
    path: '/interview/:id',
    name: 'interview',
    component: InterviewView,
    props: true
  },
  {
    path: '/summary/:interviewId',
    name: 'summary',
    component: SummaryView,
    props: true
  },
  {
    path: '/tts-test',
    name: 'ttsTest',
    component: TTSTestView
  }
]

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes
})

export default router
