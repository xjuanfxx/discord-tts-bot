/* eslint-disable max-params */

/**
 * This class represents the data that is used to run the TTSPlayer.
 */
class Payload {
  constructor(resource, sentence, providerName, extras, format = null) {
    /**
     * The readable stream or URL that points to a readable stream of the TTS message to be played.
     * @type {string|ReadableStream}
     */
    this.resource = resource;

    /**
     * The sentence that will be played for TTS.
     * @type {string}
     */
    this.sentence = sentence;

    /**
     * The name of the provider. Generally should be set to the NAME static property of any concrete provider.
     * @type {string}
     */
    this.providerName = providerName;

    /**
     * Any extra information that the payload should contain.
     * @type {object}
     */
    this.extras = extras;

    /**
     * The container format of the audio (e.g. "mp3"), if the provider knows it. With it, ffmpeg starts
     * decoding right away instead of waiting for enough data to detect the format (~1s less until it speaks).
     * @type {string|null}
     */
    this.format = format;
  }
}

module.exports = Payload;
