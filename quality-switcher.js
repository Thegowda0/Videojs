/**
 * Video.js Quality Switcher for Bunny Stream
 * Supports dynamic quality switching with .m3u8 HLS streams
 */

class QualitySwitcher {
  constructor(videoPlayer, options = {}) {
    this.player = videoPlayer;
    this.options = {
      autoQuality: options.autoQuality || false,
      qualityLabels: options.qualityLabels || {
        '720': '720p',
        '1080': '1080p',
        '480': '480p',
        '360': '360p'
      },
      onQualityChange: options.onQualityChange || null,
      ...options
    };
    
    this.currentQuality = null;
    this.availableQualities = [];
    this.init();
  }

  /**
   * Initialize the quality switcher
   */
  init() {
    this.player.on('loadedmetadata', () => this.detectQualities());
    this.setupQualityMenu();
  }

  /**
   * Parse .m3u8 playlist and extract available qualities
   */
  async detectQualities() {
    try {
      const src = this.player.currentSrc();
      if (!src || !src.src.includes('.m3u8')) return;

      const playlistUrl = src.src;
      const response = await fetch(playlistUrl);
      const playlist = await response.text();

      this.availableQualities = this.parsePlaylist(playlist);
      this.updateQualityMenu();
    } catch (error) {
      console.error('Error detecting qualities:', error);
    }
  }

  /**
   * Parse M3U8 playlist to extract quality variants
   */
  parsePlaylist(playlistText) {
    const qualities = [];
    const lines = playlistText.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Look for EXT-X-STREAM-INF lines (quality variants)
      if (line.startsWith('#EXT-X-STREAM-INF')) {
        const resolution = this.extractResolution(line);
        const bandwidth = this.extractBandwidth(line);
        const url = lines[i + 1]?.trim();

        if (url && resolution) {
          qualities.push({
            resolution: resolution,
            bandwidth: bandwidth,
            url: this.resolveUrl(url),
            label: this.options.qualityLabels[resolution] || `${resolution}p`
          });
        }
      }
    }

    // Sort by resolution descending
    qualities.sort((a, b) => parseInt(b.resolution) - parseInt(a.resolution));
    return qualities;
  }

  /**
   * Extract resolution from RESOLUTION tag
   */
  extractResolution(line) {
    const match = line.match(/RESOLUTION=(\d+x)?(\d+)/);
    return match ? match[2] : null;
  }

  /**
   * Extract bandwidth from BANDWIDTH tag
   */
  extractBandwidth(line) {
    const match = line.match(/BANDWIDTH=(\d+)/);
    return match ? parseInt(match[1]) : 0;
  }

  /**
   * Resolve relative URLs
   */
  resolveUrl(url) {
    if (url.startsWith('http')) return url;
    const baseUrl = this.player.currentSrc().src.split('/').slice(0, -1).join('/');
    return `${baseUrl}/${url}`;
  }

  /**
   * Setup quality menu in Video.js
   */
  setupQualityMenu() {
    const menuButton = new VideoJs.getComponent('MenuButton');
    const MenuButton = VideoJs.extend(menuButton, {
      constructor: function() {
        menuButton.call(this);
        this.addClass('vjs-quality-button');
        this.controlText('Quality');
      },
      createItems: () => {
        const items = [];
        
        // Add Auto quality option
        if (this.options.autoQuality) {
          items.push({
            label: 'Auto',
            value: 'auto',
            selected: true
          });
        }

        // Add quality options
        this.availableQualities.forEach(quality => {
          items.push({
            label: quality.label,
            value: quality.url
          });
        });

        return items;
      }
    });

    const qualityButton = this.player.controlBar.addChild('MenuButton');
    qualityButton.addClass('vjs-quality-button');
    qualityButton.controlText('Quality');
  }

  /**
   * Update quality menu with available qualities
   */
  updateQualityMenu() {
    const menu = this.player.controlBar.getChild('MenuButton');
    if (!menu) return;

    menu.createItems().forEach((item, index) => {
      const menuItem = menu.children()[index];
      if (menuItem) {
        menuItem.on('click', () => {
          this.switchQuality(item.value);
        });
      }
    });
  }

  /**
   * Switch to specified quality
   */
  switchQuality(qualityUrl) {
    const currentTime = this.player.currentTime();
    const wasPlaying = !this.player.paused();

    // Update video source
    this.player.src({ src: qualityUrl, type: 'application/x-mpegURL' });

    // Restore playback state
    this.player.currentTime(currentTime);
    if (wasPlaying) {
      this.player.play();
    }

    // Update current quality
    this.currentQuality = qualityUrl;

    // Trigger callback
    if (this.options.onQualityChange) {
      this.options.onQualityChange({
        quality: qualityUrl,
        qualities: this.availableQualities
      });
    }
  }

  /**
   * Get current quality
   */
  getCurrentQuality() {
    return this.currentQuality;
  }

  /**
   * Get all available qualities
   */
  getAvailableQualities() {
    return this.availableQualities;
  }

  /**
   * Auto select best quality based on bandwidth
   */
  autoBestQuality() {
    if (this.availableQualities.length === 0) return;

    // Use navigator.connection if available
    if (navigator.connection) {
      const effectiveType = navigator.connection.effectiveType;
      let bestQuality = this.availableQualities[0];

      if (effectiveType === '4g') {
        bestQuality = this.availableQualities[0]; // Highest quality
      } else if (effectiveType === '3g') {
        bestQuality = this.availableQualities[Math.floor(this.availableQualities.length / 2)];
      } else {
        bestQuality = this.availableQualities[this.availableQualities.length - 1]; // Lowest quality
      }

      this.switchQuality(bestQuality.url);
    }
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = QualitySwitcher;
}