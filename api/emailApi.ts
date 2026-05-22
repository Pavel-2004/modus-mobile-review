// API for sending meeting email summaries
import { authApi } from './authApi';

interface MeetingEmailData {
  meetingName: string;
  transcript: Array<{
    speaker: number;
    text: string;
    confidence: number;
    timestamp: string;
  }>;
  suggestions: Array<{
    id: string;
    title: string;
    summary: string;
    priority: string;
  }>;
  factChecks: Array<{
    id: string;
    timestamp: string;
    data: any;
  }>;
  explains: Array<{
    id: string;
    timestamp: string;
    data: any;
  }>;
  context?: string;
  contextName?: string;
}

export const emailApi = {
  async sendMeetingSummary(data: MeetingEmailData): Promise<{ success: boolean; message: string }> {
    try {
      console.log('📧 Sending meeting summary email...');
      
      // Fire and forget - don't wait for response
      // Use authApi.authenticatedFetch to include Bearer token
      const url = `${authApi.getBaseUrl()}/api/meeting/past-meeting-summary`;

      authApi.authenticatedFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          meeting_name: data.meetingName,
          transcript: data.transcript,
          suggestions: data.suggestions,
          fact_checks: data.factChecks,
          explanations: data.explains,
          context: data.context,
          context_name: data.contextName,
          date: new Date().toISOString(),
        }),
      }).then(response => {
        if (response.ok) {
          console.log('✅ Email sent successfully');
        } else {
          console.error('⚠️ Email request failed:', response.status);
        }
      }).catch(error => {
        console.error('⚠️ Email request error:', error);
      });

      // Return immediately without waiting
      console.log('📧 Email request sent, will be delivered shortly');
      return { success: true, message: 'Email will be sent shortly' };
    } catch (error) {
      console.error('❌ Error sending email:', error);
      return { success: false, message: 'Failed to send email' };
    }
  },
};

