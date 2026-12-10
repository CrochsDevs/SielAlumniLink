import axios from "axios";
import api from "./axios";

export const announcementDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "long",
  timeZone: "Asia/Manila",
});

export async function getPublicAnnouncements(signal) {
  const { data } = await axios.get(api.getUri({ url: "/announcements/public" }), {
    signal,
    timeout: api.defaults.timeout,
  });
  if (!Array.isArray(data?.data)) throw new Error("Invalid announcements response");
  return data.data;
}
