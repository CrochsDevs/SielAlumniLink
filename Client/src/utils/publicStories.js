import axios from "axios";
import api from "./axios";

const storiesPath = "/feed/stories/public";

async function fetchStories(path, signal) {
  const { data } = await axios.get(api.getUri({ url: path }), {
    signal,
    timeout: api.defaults.timeout,
  });
  return data.data;
}

export async function getPublicStories(signal) {
  const stories = await fetchStories(storiesPath, signal);
  if (!Array.isArray(stories)) throw new Error("Invalid stories response");
  return stories;
}

export function getPublicStory(id, signal) {
  return fetchStories(`${storiesPath}/${encodeURIComponent(id)}`, signal);
}

export function storyPhoto(story, image) {
  return {
    src: api.getUri({ url: `${storiesPath}/${encodeURIComponent(story._id)}/images/${encodeURIComponent(image.id)}` }),
    alt: image.alt || "",
  };
}
