// Frontend API services
import apiClient from './apiClient';
import errorHandler from '../utils/errorHandler';

// Base service class with common error handling
class BaseService {
  constructor(resource) {
    this.resource = resource;
  }

  async handleRequest(request, options = {}) {
    try {
      const response = await request();
      // The apiClient already returns the full response object from backend
      // Backend returns { success: true, data: {...} }
      // We want to return just the response for consistency
      return response;
    } catch (error) {
      // Use centralized error handler
      errorHandler.handle(error, {
        component: this.resource,
        ...options
      });
      
      // Re-throw for component-level handling if needed
      throw error;
    }
  }
}

// Topics service
class TopicsService extends BaseService {
  constructor() {
    super('Topics');
  }

  async getAllTopics() {
    return this.handleRequest(() => apiClient.get('/topics'));
  }

  async getTopic(id) {
    return this.handleRequest(() => apiClient.get(`/topics/${id}`));
  }

  async createTopic(topicData) {
    return this.handleRequest(() => apiClient.post('/topics', topicData));
  }

  async updateTopic(id, topicData) {
    return this.handleRequest(() => apiClient.put(`/topics/${id}`, topicData));
  }

  async deleteTopic(id) {
    return this.handleRequest(() => apiClient.delete(`/topics/${id}`));
  }
}

// Interviews service
class InterviewsService extends BaseService {
  constructor() {
    super('Interviews');
  }

  async startInterview(topicId, styleKey, mode, voiceId, allowCamera) {
    return this.handleRequest(() => apiClient.post('/interviews', { topicId, styleKey, mode, voiceId, allowCamera }));
  }

  async getInterviewStatus(id) {
    return this.handleRequest(() => apiClient.get(`/interviews/${id}`));
  }

  async submitResponse(id, response, emotionalState) {
    return this.handleRequest(() => apiClient.post(`/interviews/${id}/response`, { response, emotionalState }));
  }

  async getNextQuestion(id) {
    return this.handleRequest(() => apiClient.post(`/interviews/${id}/next`));
  }

  async endInterview(id) {
    return this.handleRequest(() => apiClient.post(`/interviews/${id}/end`));
  }

  async getInterviewsByTopic(topicId) {
    return this.handleRequest(() => apiClient.get(`/interviews/topic/${topicId}`));
  }

  async confirmLastQuestion(id) {
    return this.handleRequest(() => apiClient.post(`/interviews/${id}/confirm-last`));
  }
}

// Summaries service
class SummariesService extends BaseService {
  constructor() {
    super('Summaries');
  }

  async getSummary(interviewId) {
    return this.handleRequest(() => apiClient.get(`/summaries/${interviewId}`));
  }

  async exportSummary(interviewId, format = 'json') {
    return this.handleRequest(() => apiClient.post(`/summaries/${interviewId}/export`, { format }));
  }

  async getAllSummaries() {
    return this.handleRequest(() => apiClient.get('/summaries'));
  }

  async deleteSummary(interviewId) {
    return this.handleRequest(() => apiClient.delete(`/summaries/${interviewId}`));
  }

  async batchDeleteSummaries(summaryIds) {
    return this.handleRequest(() => apiClient.post('/summaries/batch-delete', { summaryIds }));
  }

  async batchExportSummaries(summaryIds, format = 'json') {
    return this.handleRequest(() => apiClient.post('/summaries/batch-export', { summaryIds, format }));
  }
}

// Create service instances
const topicsService = new TopicsService();
const interviewsService = new InterviewsService();
const summariesService = new SummariesService();

// Export both individual services and legacy API format for backward compatibility
export const topicsAPI = {
  getAllTopics: () => topicsService.getAllTopics(),
  getTopic: (id) => topicsService.getTopic(id),
  createTopic: (topicData) => topicsService.createTopic(topicData),
  updateTopic: (id, topicData) => topicsService.updateTopic(id, topicData),
  deleteTopic: (id) => topicsService.deleteTopic(id)
};

export const interviewsAPI = {
  startInterview: (topicId, styleKey, mode, voiceId, allowCamera) => interviewsService.startInterview(topicId, styleKey, mode, voiceId, allowCamera),
  getInterviewStatus: (id) => interviewsService.getInterviewStatus(id),
  submitResponse: (id, response, emotionalState) => interviewsService.submitResponse(id, response, emotionalState),
  getNextQuestion: (id) => interviewsService.getNextQuestion(id),
  endInterview: (id) => interviewsService.endInterview(id),
  getInterviewsByTopic: (topicId) => interviewsService.getInterviewsByTopic(topicId),
  confirmLastQuestion: (id) => interviewsService.confirmLastQuestion(id)
};

export const summariesAPI = {
  getSummary: (interviewId) => summariesService.getSummary(interviewId),
  exportSummary: (interviewId, format) => summariesService.exportSummary(interviewId, format),
  getAllSummaries: () => summariesService.getAllSummaries(),
  deleteSummary: (interviewId) => summariesService.deleteSummary(interviewId),
  batchDeleteSummaries: (summaryIds) => summariesService.batchDeleteSummaries(summaryIds),
  batchExportSummaries: (summaryIds, format) => summariesService.batchExportSummaries(summaryIds, format)
};

// Export services for direct use
export {
  topicsService,
  interviewsService,
  summariesService
};

// Default export for backward compatibility
export default {
  topics: topicsAPI,
  interviews: interviewsAPI,
  summaries: summariesAPI
};