// Google Calendar API types

export type CalendarEvent = {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  attendees?: Array<{
    email: string;
    displayName?: string;
    responseStatus?: string;
  }>;
  conferenceData?: {
    conferenceId?: string;
    conferenceSolution?: {
      name?: string;
      iconUri?: string;
    };
    entryPoints?: Array<{
      entryPointType?: string;
      uri?: string;
      label?: string;
    }>;
    createRequest?: {
      requestId: string;
      conferenceSolutionKey?: {
        type: string;
      };
    };
  };
  hangoutLink?: string;
  htmlLink?: string;
  status?: string;
  created?: string;
  updated?: string;
};

export type CalendarEventList = {
  kind?: string;
  items?: CalendarEvent[];
  nextPageToken?: string;
};

// Gmail API types

export type GmailMessage = {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: {
    mimeType?: string;
    headers?: Array<{
      name: string;
      value: string;
    }>;
    body?: {
      data?: string;
      size?: number;
    };
    parts?: Array<{
      mimeType?: string;
      body?: {
        data?: string;
      };
    }>;
  };
  internalDate?: string;
};

export type GmailMessageList = {
  messages?: Array<{ id: string; threadId: string }>;
  nextPageToken?: string;
  resultSizeEstimate?: number;
};

export type GmailThread = {
  id?: string;
  snippet?: string;
  messages?: GmailMessage[];
};

export type GmailSendResult = {
  id: string;
  threadId: string;
  labelIds?: string[];
};
