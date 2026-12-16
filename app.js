/* qrcode-generator 1.4.4 · MIT · Kazuhiko Arase */
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));


/* Taqui · Autogestión A (invitados) · app de productora, organizadores, invitados y puerta.
   Sin dependencias: Supabase Auth y PostgREST por fetch. QR con qrcode-generator (va antes en app.js).
   Rutas: /  ·  /nueva  ·  /p/<productora>  ·  /ev/<evento>/<pestaña>  ·  /i/<token>  ·  /o/<evento>  ·  /e/<link>  ·  /puerta */
(function () {
  "use strict";
  var CFG = window.TKA_CFG || {};
  (function () {   // favicon a prueba: ciruela por defecto; ?favicon=rojo o ?favicon=ciruela lo cambia y lo recuerda en este navegador
    var q = new URLSearchParams(location.search).get("favicon"), v = null;
    try { if (q) localStorage.setItem("tka_fav", q); v = localStorage.getItem("tka_fav"); } catch (e) { v = q; }
    if (v === "rojo" && CFG.fav_rojo) { var l = document.getElementById("fav"); if (l) l.href = CFG.fav_rojo; }
  })();
  var PROD = !!CFG.prod && location.hostname === CFG.prod.host;   // v0.9.2: producción solo en su dirección; el resto usa la base de pruebas
  var SB = PROD ? CFG.prod.sb : CFG.sb, ANON = PROD ? CFG.prod.anon : CFG.anon, APP = (CFG.app || location.origin).replace(/\/+$/, "");
  if (!PROD) {   // como en Musical Moments: franja amarilla y [PRUEBAS] en la pestaña
    document.title = "[PRUEBAS] " + document.title;
    var fr = document.createElement("div"); fr.className = "franja-pruebas"; fr.textContent = "ENTORNO DE PRUEBAS · datos ficticios";
    document.body.insertBefore(fr, document.body.firstChild);
  }
  var TZ = "America/Argentina/Buenos_Aires";
  var JSQR_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
  var raiz = document.getElementById("app");
  var limpiar = [];                       // timers y cámaras de la vista actual

  // ---------- utilidades ----------
  function h(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function toast(t) { var e = $("#toast"); e.textContent = t; e.classList.add("ver"); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove("ver"); }, 2600); }
  function ini(n) { return String(n || "?").trim().split(/\s+/).map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase(); }
  var DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  var DIAS_L = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  function partes(iso) {
    var d = new Date(iso), f = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" });
    var o = {}; f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); return o;
  }
  function fecha(iso) { if (!iso) return ""; var p = partes(iso); var dw = new Date(iso); var w = DIAS[new Date(dw.getTime() - 3 * 3600e3).getUTCDay()];
    return w.charAt(0).toUpperCase() + w.slice(1) + " " + (+p.day) + "/" + (+p.month) + " · " + (+p.hour) + (p.minute !== "00" ? ":" + p.minute : "") + " h"; }
  function fechaR(iso, hasta) {   // «Sáb 20/3 · 21 a 2 h» cuando hay hora de fin
    if (!hasta) return fecha(iso); var p = partes(hasta);
    return fecha(iso).replace(/ h$/, " a " + (+p.hour === 24 ? 0 : +p.hour) + (p.minute !== "00" ? ":" + p.minute : "") + " h"); }
  function fechaLarga(iso) {   // «Sábado 20 de marzo»
    if (!iso) return ""; var p = partes(iso), w = DIAS_L[new Date(new Date(iso).getTime() - 3 * 3600e3).getUTCDay()];
    return w.charAt(0).toUpperCase() + w.slice(1) + " " + (+p.day) + " de " + MESES[+p.month - 1]; }
  function dia(iso) { if (!iso) return ""; var p = partes(iso); return (+p.day) + "/" + (+p.month); }
  function aLocal(iso) { if (!iso) return { f: "", h: "" }; var p = partes(iso); return { f: p.year + "-" + p.month + "-" + p.day, h: (p.hour === "24" ? "00" : p.hour) + ":" + p.minute }; }
  function deLocal(f, hh) { return f && hh ? f + "T" + hh + ":00-03:00" : null; }   // Argentina, sin horario de verano
  var ICO_WA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="#1FA855" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.7-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3z"/></svg>';
  var ICO_MAIL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
  function normCel(t) {   // celular → +549 + área + número (Argentina) o +<país>… (otro país); "" si no se puede
    var s0 = String(t || "").trim(), d = s0.replace(/\D/g, ""), intl = /^\+|^00/.test(s0);
    if (/^00/.test(s0)) d = d.slice(2);
    if (intl || /^54/.test(d) && d.length >= 12) {
      if (!/^54/.test(d)) return d.length >= 8 ? "+" + d : "";          // otro país: tal cual
      d = d.slice(2); if (d[0] === "9") d = d.slice(1);                   // +54 9 … o +54 …
    }
    if (d[0] === "0") d = d.slice(1);                                     // 011 …
    if (d.length === 10 && d.slice(0, 2) === "15") return "";              // 15 5555-1234: falta la característica
    if (d.length === 12) for (var a = 2; a <= 4; a++) if (d.substr(a, 2) === "15") { d = d.slice(0, a) + d.slice(a + 2); break; }   // 11 15 5555-1234
    return d.length === 10 ? "+549" + d : "";
  }
  function celLindo(c) { var m = /^\+549(\d{10})$/.exec(c || ""); if (!m) return c || ""; var d = m[1], a = d.slice(0, 2) === "11" ? 2 : 3; return d.slice(0, a) + " " + d.slice(a, 6) + "-" + d.slice(6); }
  function waUrl(tel, texto) {
    var c = normCel(tel);
    return "https://wa.me/" + (c ? c.slice(1) : "") + "?text=" + encodeURIComponent(texto);
  }
  var ERR = {
    nada_que_pagar: "Este evento no tiene nada para pagar.", mercado_pago: "Mercado Pago no respondió. Probá de nuevo en un rato.", sin_mercado_pago: "El cobro con Mercado Pago no está configurado.", pago_rechazado: "El pago no se aprobó. Probá de nuevo con otro medio.", pago_pendiente: "El pago está en proceso: cuando Mercado Pago lo apruebe, se habilita «Publicar».",
    modo_falta: "Elegí cómo se invita",
    personas_invalido: "Completá cuántas personas tienen sus entradas",
    sin_sesion: "Tu sesión venció. Volvé a entrar.", sin_permiso: "No tenés permiso para esto.", red: "No hay conexión. Probá de nuevo.",
    nombre_invalido: "Revisá el nombre (2 a 80 letras).", mail_invalido: "Revisá el mail.", slug_invalido: "La dirección solo admite minúsculas, números y guiones (3 a 40).",
    slug_ocupado: "Esa dirección ya está tomada. Probá otra.", limite_productoras: "Llegaste al máximo de productoras.", titulo_invalido: "Revisá el nombre del evento.",
    cupo_completo: "Ya usaste todo tu cupo.", ya_invitado: "Esa persona ya está invitada a este evento.", sin_lugar: "No quedan lugares en el evento.",
    lista_cerrada: "La lista ya cerró.", envio_cerrado: "El evento ya empezó.", sin_fecha: "El evento todavía no tiene fecha.", no_aprobado: "Todavía no te aprobaron como organizador.",
    falta_dni: "Falta el DNI.", falta_celular: "Falta el celular.", falta_responsable: "Faltan los datos del adulto responsable.", dni_invalido: "Revisá el DNI.",
    celular_invalido: "Revisá el celular.", telefono_responsable_invalido: "Revisá el teléfono del responsable.", nombre_responsable_invalido: "Revisá el nombre del responsable.",
    es_la_propia: "Tu propia entrada no se puede quitar.", ya_ingreso: "Ya ingresó al evento: no se puede quitar.", no_publicado: "El evento todavía no está activo.", evento_inactivo: "El evento todavía no está activo: las entradas se envían después de activarlo.", cupon_invalido: "Ese cupón no existe.", cupon_vencido: "Ese cupón está vencido.", cupon_agotado: "Ese cupón ya se usó todas las veces posibles.", cupon_no_aplica: "El cupón vale solo para el primer pago.",
    completo: "Ya no hay lugar para más organizadores.", no_existe: "Este link no existe.", falta_pago: "Falta el pago para publicar.", cupo_invalido: "Revisá el cupo total.",
    cupo_menor_que_ocupado: "El cupo no puede ser menor que los lugares ya usados.", hasta_invalido: "Revisá la hora de fin.", ya_tiene_productora: "Este mail ya administra una productora.", apellido_invalido: "Falta el apellido.", lugar_invalido: "Falta el nombre del lugar.", fecha_invalida: "Revisá la fecha.",
    cierre_invalido: "Revisá el cierre de listas.", valor_invalido: "Revisá los valores.", imagen_invalida: "No se pudo usar esa imagen.", campos_invalidos: "Revisá los datos a pedir.",
    pin_invalido: "El PIN tiene que tener de 4 a 6 números.", resend: "No se pudieron mandar los mails. Probá de nuevo en un rato.", falta_configuracion: "El envío de mails todavía no está configurado."
  };
  function msg(r) { var e = r && (r.error || r.message); return ERR[e] || (e ? "Algo salió mal (" + e + ")." : "Algo salió mal."); }

  // ---------- sesión (Supabase Auth) ----------
  var S = null;
  try { S = JSON.parse(localStorage.getItem("tka_s") || "null"); } catch (e) { S = null; }
  function guardar(s) { S = s; try { s ? localStorage.setItem("tka_s", JSON.stringify(s)) : localStorage.removeItem("tka_s"); } catch (e) {} }
  function sesionDe(j) {
    var md = (j.user && j.user.user_metadata) || {};   // con Google viene el nombre de la cuenta
    return { at: j.access_token, rt: j.refresh_token, exp: +j.expires_at || Math.floor(Date.now() / 1000) + (+j.expires_in || 3600), nom: md.full_name || md.name || (S && S.nom) || "" };
  }
  function nombreUsuario(email, completo) {   // el de la cuenta de Google; si entró con código, sale del mail
    if (S && S.nom) return completo ? S.nom : S.nom.split(" ")[0];
    var l = String(email || "").split("@")[0].split("+")[0].split(/[._-]/)[0];
    return l ? l.charAt(0).toUpperCase() + l.slice(1) : "";
  }
  function auth(path, body) {
    return fetch(SB + "/auth/v1/" + path, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._ok = r.ok; return j; }); })
      .catch(function () { return { _ok: false, error: "red" }; });
  }
  function token() {
    if (!S) return Promise.resolve(null);
    if (Date.now() / 1000 < S.exp - 60) return Promise.resolve(S.at);
    return auth("token?grant_type=refresh_token", { refresh_token: S.rt }).then(function (j) {
      if (!j._ok || !j.access_token) { guardar(null); return null; }
      guardar(sesionDe(j)); return S.at;
    });
  }
  // vuelta de Google: #access_token=…&refresh_token=…
  (function () {
    if (location.hash.indexOf("access_token=") < 0) return;
    var q = {}; location.hash.slice(1).split("&").forEach(function (kv) { var i = kv.indexOf("="); q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    if (q.access_token) guardar(sesionDe(q));
    history.replaceState(null, "", location.pathname + location.search);
  })();
  function salir() { var t = S && S.at; guardar(null); if (t) fetch(SB + "/auth/v1/logout", { method: "POST", headers: { apikey: ANON, Authorization: "Bearer " + t } }).catch(function () {}); ir("/"); }

  function rpc(fn, args) {
    return token().then(function (t) {
      return fetch(SB + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: ANON, Authorization: "Bearer " + (t || ANON), "Content-Type": "application/json" }, body: JSON.stringify(args || {}) });
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) return { ok: false, error: (j && (j.message || j.code)) || "red" };
        return j == null ? { ok: false, error: "red" } : j;
      });
    }).catch(function () { return { ok: false, error: "red" }; });
  }
  function funcion(nombre, body) {
    return token().then(function (t) {
      return fetch(SB + "/functions/v1/" + nombre, { method: "POST", headers: { apikey: ANON, Authorization: "Bearer " + (t || ANON), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "red" }; }); }).catch(function () { return { ok: false, error: "red" }; });
  }
  function subir(prod, archivo, conVista) {
    var ext = (archivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
    var ruta = prod + "/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + "." + ext;
    var tok;
    var mandar = function (r, cuerpo, tipo) { return fetch(SB + "/storage/v1/object/tk-imagenes/" + r, { method: "POST", headers: { apikey: ANON, Authorization: "Bearer " + tok, "Content-Type": tipo, "x-upsert": "false" }, body: cuerpo }); };
    return token().then(function (t) { tok = t; return mandar(ruta, archivo, archivo.type); })
      .then(function (r) {
        if (!r.ok) return null;
        var url = SB + "/storage/v1/object/public/tk-imagenes/" + ruta;
        if (!conVista) return url;
        // copia chica para la vista previa de WhatsApp (descarta imágenes de más de ~300 KB): JPG de 600 px, mismo nombre + «-og.jpg»
        return reducir(archivo, 600, 0.8).then(function (b) { return b ? mandar(ruta.replace(/\.[^.]+$/, "-og.jpg"), b, "image/jpeg") : null; })
          .then(function () { return url; }, function () { return url; });
      }).catch(function () { return null; });
  }
  function reducir(archivo, ancho, calidad) {
    return new Promise(function (ok) {
      var img = new Image(), u = URL.createObjectURL(archivo);
      img.onload = function () {
        var w = Math.min(ancho, img.naturalWidth), hh = Math.round(img.naturalHeight * w / img.naturalWidth);
        var cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, hh); cx.drawImage(img, 0, 0, w, hh);
        URL.revokeObjectURL(u);
        cv.toBlob(function (b) { ok(b); }, "image/jpeg", calidad);
      };
      img.onerror = function () { URL.revokeObjectURL(u); ok(null); };
      img.src = u;
    });
  }

  // ---------- navegación ----------
  function ir(p) { history.pushState(null, "", p); pintar(); window.scrollTo(0, 0); }
  window.addEventListener("popstate", pintar);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-ir]");
    if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); ir(a.getAttribute("href")); }
  });
  function poner(html) { raiz.innerHTML = html; }
  function cargando() { poner('<div class="cargando"><span></span></div>'); }
  function pintar() {
    limpiar.forEach(function (f) { try { f(); } catch (e) {} }); limpiar = [];
    var p = location.pathname.split("/").filter(Boolean);
    document.body.className = "";
    if (p[0] === "e" && p[1]) return vInvitado(p[1]);
    if (p[0] === "puerta") return vPuerta();
    if (p[0] === "i" && p[1]) return vInscripcion(p[1]);
    if (!S) return vLogin();
    if (p[0] === "nueva") return vNuevaProductora();
    if (p[0] === "nuevo") return vNuevoEvento();
    if (p[0] === "p" && p[1]) return p[2] === "config" ? vConfigProductora(p[1]) : vProductora(p[1]);
    if (p[0] === "ev" && p[1] && p[2] === "vista") return vVistaPrevia(p[1]);
    if (p[0] === "ev" && p[1]) return vEvento(p[1], p[2]);   // sin paso: Publicar si está completo, si no Datos
    if (p[0] === "o" && p[1]) return vMiLista(p[1]);
    return vInicio(p[0] === "inicio");   // «/inicio» (el link «‹ Inicio»): sin saltos automáticos, para poder crear productora o cambiar de evento
  }
  function cab(contenido, extra) {
    return '<header class="cab"><div class="cont">' + contenido + "</div>" + (extra || "") + "</header>";
  }
  function cabEv(img, contenido, ancho) {   // encabezado del evento: el flyer difuminado de fondo, alineado con el cuerpo
    return '<header class="cab cab-ev">' + (img ? '<div class="ev-bg" style="background-image:url(\'' + h(img) + '\')"></div>' : "") +
      '<div class="cont' + (ancho ? " lista-ancha" : "") + '">' + contenido + "</div></header>";
  }
  function barraUsuario(volver, logo) {
    return '<div class="fila ent"><span class="marca">' + (volver ? '<a class="volver" href="' + h(volver[0]) + '" data-ir>‹ ' + h(volver[1]) + "</a>" : logoTaqui()) + '</span>' +
      '<div class="fila" style="gap:14px">' + (logo ? '<img class="logo-prod" src="' + h(logo) + '" alt="">' : "") +
      (S ? '<button class="btn txt" style="color:#D8CCE2" data-salir>Salir</button>' : "") + "</div></div>";
  }
  raiz.addEventListener("click", function (e) { if (e.target.closest("[data-salir]")) salir(); });

  // ---------- login (Google o código por mail) ----------
  function vLogin(titulo, texto) {
    poner(cab(barraUsuario()) + '<main class="cont ang">' +
      '<div class="col"><h1>' + h(titulo || "Entrá a Taqui") + '</h1><p class="chico">' + h(texto || "") + "</p></div>" +
      formLogin() + "</main>");
    activarLogin(function () { pintar(); });
  }
  function formLogin() {
    return '<div class="tarj" id="lg">' +
      '<button class="btn google lleno" id="lg-g"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Continuar con Google</button>' +
      '<div class="sep">o con tu mail</div>' +
      '<div class="col" id="lg-1"><label>Mail<input type="email" id="lg-mail" autocomplete="email" inputmode="email" placeholder="nombre@mail.com"></label>' +
      '<button class="btn osc lleno" id="lg-env">Enviar código</button></div>' +
      '<div class="col oculto" id="lg-2"><p class="chico" id="lg-dice"></p><label>Código<input id="lg-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label>' +
      '<button class="btn osc lleno" id="lg-ok">Entrar</button><button class="btn txt" id="lg-otro">Usar otro mail</button>' +
      '</div>' +
      '<p class="error" id="lg-err"></p></div>';
  }
  function activarLogin(listo) {
    var mail = "";
    $("#lg-g").onclick = function () { location.href = SB + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.origin + location.pathname); };
    $("#lg-env").onclick = function () {
      mail = $("#lg-mail").value.trim().toLowerCase(); $("#lg-err").textContent = "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { $("#lg-err").textContent = ERR.mail_invalido; return; }
      this.disabled = true; var b = this;
      auth("otp", { email: mail, create_user: true }).then(function (j) {
        b.disabled = false;
        if (!j._ok) { $("#lg-err").textContent = j.error === "red" ? ERR.red : (j.code === 429 || /rate|seconds/i.test(j.msg || j.message || "") ? "Esperá un minuto antes de pedir otro código." : "No pudimos mandar el código. Probá de nuevo."); return; }
        $("#lg-1").classList.add("oculto"); $("#lg-2").classList.remove("oculto");
        $("#lg-dice").textContent = "Código enviado a " + mail; $("#lg-cod").focus();
      });
    };
    $("#lg-ok").onclick = function () {
      var c = $("#lg-cod").value.replace(/\D/g, ""); $("#lg-err").textContent = "";
      if (c.length < 6 || c.length > 8) { $("#lg-err").textContent = "Código incompleto"; return; }
      this.disabled = true; var b = this;
      auth("verify", { type: "email", email: mail, token: c }).then(function (j) {
        b.disabled = false;
        if (!j._ok || !j.access_token) { $("#lg-err").textContent = j.error === "red" ? ERR.red : "Código incorrecto o vencido."; return; }
        guardar(sesionDe(j)); listo();
      });
    };
    $("#lg-cod").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#lg-ok").click(); });
    $("#lg-mail").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#lg-env").click(); });
    $("#lg-otro").onclick = function () { $("#lg-2").classList.add("oculto"); $("#lg-1").classList.remove("oculto"); };
  }

  // ---------- «¿Cómo se invita?» (a15) ----------
  var MODOS = [
    ["yo", "Invito yo", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"],
    ["varios", "Invitamos entre varios, de las mismas entradas", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a7 7 0 0 1 4 7"],
    ["cada_uno", "Cada uno tiene sus entradas", "M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM10 8v10"]];
  function modosHtml(sel) {
    return '<div class="modos" role="radiogroup" aria-label="Cómo se invita">' + MODOS.map(function (m) {
      return '<button type="button" role="radio" data-modo="' + m[0] + '" aria-checked="' + (sel === m[0]) + '"><i aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + m[2] + '"/></svg></i><span>' + m[1] + "</span></button>";
    }).join("") + "</div>";
  }
  function tarjEvento(e, extra) {
    return '<a class="tarj link" href="' + (e.href || "/ev/" + e.id) + '" data-ir><div class="fila" style="align-items:flex-start;gap:14px">' +
      (e.imagen_url ? '<img class="flyer" src="' + h(e.imagen_url) + '" alt="">' : '<div class="flyer"></div>') +
      '<div class="col" style="gap:4px;flex:1;min-width:0"><div class="fila ent"><b>' + h(e.titulo) + "</b>" + (e.estado_pub ? estadoTxt(e) : "") + "</div>" +
      '<span class="chico">' + (e.fecha ? h(fecha(e.fecha)) + (e.lugar ? " · " + h(e.lugar) : "") : "Sin fecha") + "</span>" + (extra || "") + "</div></div></a>";
  }

  // ---------- inicio ----------
  function vInicio(sinSalto) {
    cargando();
    rpc("tk_a_yo").then(function (y) {
      if (!y.ok) { if (y.error === "sin_sesion") { guardar(null); return pintar(); } return poner(cab(barraUsuario()) + '<main class="cont"><p class="aviso mal">' + h(msg(y)) + "</p></main>"); }
      var mia = y.productoras.filter(function (p) { return p.rol === "duena"; })[0];
      var org = y.organizador_en.filter(function (o) { return !o.creador; });   // en los eventos que creó ya entra como administradora
      if (!y.productoras.length && !org.length) {   // primera vez: dos caminos
        poner(cab(barraUsuario() + "<h1>Hola" + (nombreUsuario(y.email) ? ", " + h(nombreUsuario(y.email)) : "") + "</h1>") + '<main class="cont ang">' +
          '<button class="opcion" id="in-org"><i aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18v11H3zM3 9l2-5h14l2 5M8 13h8"/></svg></i><span>Organizar un evento</span></button>' +
          '<a class="opcion" href="/nueva" data-ir><i aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V7l8-4 8 4v14M9 21v-6h6v6"/></svg></i><span>Soy productora</span></a></main>');
        $("#in-org").onclick = function () { this.disabled = true; ir("/nuevo"); };
        return;
      }
      if (!sinSalto && mia && !mia.oculta && !org.length && y.productoras.length === 1) return ir("/p/" + mia.id);
      if (!sinSalto && !y.productoras.length && org.length === 1) return ir("/o/" + org[0].espectaculo_id);
      var est = { pendiente: '<span class="est est-bor">Esperando aprobación</span>', aprobado: "", rechazado: '<span class="est" style="color:var(--rojo)">No aprobado</span>' };
      var pinta = function (evs) {
        poner(cab(barraUsuario() + "<h1>Hola" + (nombreUsuario(y.email) ? ", " + h(nombreUsuario(y.email)) : "") + "</h1>") + '<main class="cont">' +
          (mia && mia.oculta ? '<section class="col"><div class="fila ent"><h2>Tus eventos</h2><a class="btn chico" href="/nuevo" data-ir style="color:#fff" id="in-nuevo">+ Nuevo evento</a></div>' +
            (evs.length ? evs.map(function (e) { return tarjEvento(e, '<span class="chico">Lo organizás</span>'); }).join("") : '<div class="tarj vacio">Todavía no tenés eventos</div>') + "</section>" : "") +
          (y.productoras.filter(function (p) { return !p.oculta; }).length ? '<section class="col"><h2>Tus productoras</h2>' + y.productoras.filter(function (p) { return !p.oculta; }).map(function (p) {
            return '<a class="tarj link" href="/p/' + p.id + '" data-ir><div class="fila ent"><b>' + h(p.nombre) + '</b><span class="chico">' + (p.rol === "duena" ? "Administrador" : "Staff") + "</span></div></a>";
          }).join("") + "</section>" : "") +
          (org.length ? '<section class="col"><h2>' + (mia && mia.oculta ? "Donde invitás" : "Eventos donde sos organizador") + "</h2>" + org.map(function (o) {
            return tarjEvento({ href: "/o/" + o.espectaculo_id, titulo: o.evento, imagen_url: o.imagen_url, fecha: o.fecha }, '<span class="chico">' + (o.productora ? h(o.productora) + " · " : "") + "Invitás</span>" + (est[o.estado] || ""));
          }).join("") + "</section>" : "") +
          (!mia ? '<section class="col"><a class="btn" href="/nuevo" data-ir>+ Nuevo evento</a></section>' : "") +
          (!mia || mia.oculta ? '<p style="text-align:center"><a href="/nueva" data-ir id="in-prod">Soy productora</a></p>' : "") +
          "</main>");
      };
      if (mia && mia.oculta) rpc("tk_a_eventos", { p_productora: mia.id }).then(function (E) { pinta((E.eventos || []).map(function (e) { return Object.assign({}, e); })); });
      else pinta([]);
    });
  }

  function vNuevoEvento() {   // «+ Nuevo evento»: nombre y cómo se invita
    var modo = null, prod = null;
    rpc("tk_a_yo").then(function (y) {
      var mia = y.ok && y.productoras.filter(function (p) { return p.rol === "duena"; })[0];
      if (mia) prod = mia.id;
      else rpc("tk_a_crear_productora_personal", { p_nombre: nombreUsuario(y.email, true) }).then(function (r) { if (r.ok) prod = r.id; });
    });
    poner(cab(barraUsuario(["/inicio", "Inicio"]) + "<h1>Nuevo evento</h1>") +
      '<main class="cont ang"><div class="tarj">' +
      '<label>Nombre del evento<input id="ne-t" maxlength="120" placeholder="Ej.: Fiesta de 15 de Sofi"></label></div>' +
      '<section class="col"><h2>¿Cómo se invita?</h2>' + modosHtml(null) + "</section>" +
      '<div class="tarj oculto" id="ne-pp"><label>Personas<input type="number" id="ne-p" min="1" max="2000" inputmode="numeric" placeholder="Ej.: 20"></label></div>' +
      '<button class="btn lleno" id="ne-ok" disabled>Crear evento</button><p class="error" id="ne-err"></p></main>');
    var listo = function () { $("#ne-ok").disabled = !modo || $("#ne-t").value.trim().length < 2 || (modo === "cada_uno" && !(parseInt($("#ne-p").value, 10) > 0)); };
    $(".modos").onclick = function (e) {
      var b = e.target.closest("[data-modo]"); if (!b) return; modo = b.getAttribute("data-modo");
      $$("[data-modo]").forEach(function (x) { x.setAttribute("aria-checked", x === b); });
      $("#ne-pp").classList.toggle("oculto", modo !== "cada_uno"); listo();
    };
    $("#ne-t").addEventListener("input", listo); $("#ne-p").addEventListener("input", listo);
    $("#ne-ok").onclick = function () {
      var b = this; b.disabled = true;
      var err = function (r) { b.disabled = false; $("#ne-err").textContent = msg(r); };
      (function esperar(n) {   // la cuenta personal se crea al entrar, si hacía falta
        if (!prod && n < 30) return setTimeout(function () { esperar(n + 1); }, 100);
        rpc("tk_a_crear_evento", { p_productora: prod, p_titulo: $("#ne-t").value }).then(function (r) {
          if (!r.ok) return err(r);
          rpc("tk_a_modo", { p_espectaculo: r.id, p_modo: modo, p_personas: modo === "cada_uno" ? parseInt($("#ne-p").value, 10) : null }).then(function (r2) {
            if (!r2.ok) return err(r2);
            ir("/ev/" + r.id + "/datos");
          });
        });
      })(0);
    };
  }

  function vNuevaProductora() {   // un mail, una productora (a10): si ya administra una, va a esa
    var oculta = null;   // si ya tiene la cuenta personal, «Soy productora» le pone nombre (a15)
    rpc("tk_a_yo").then(function (y) { var p = y.ok && y.productoras.filter(function (x) { return x.rol === "duena"; })[0]; if (p && p.oculta) oculta = p.id; else if (p && location.pathname === "/nueva") ir("/p/" + p.id); });
    poner(cab(barraUsuario(["/inicio", "Inicio"]) + "<h1>Tu productora</h1>") +
      '<main class="cont ang"><div class="tarj">' +
      '<label>Nombre de la productora<input id="np-n" maxlength="80" placeholder="Ej.: Productora del Sur"></label>' +
      '<button class="btn lleno" id="np-ok">Crear productora</button><p class="error" id="np-err"></p></div></main>');
    var base = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34).replace(/-+$/, "") || "productora"; };
    $("#np-ok").onclick = function () {   // la dirección web sale sola del nombre; si está ocupada, se le suma un número
      var b = this, nombre = $("#np-n").value, intento = 0; b.disabled = true;
      if (oculta) return rpc("tk_a_productora_visible", { p_productora: oculta, p_nombre: nombre }).then(function (r) { b.disabled = false; if (!r.ok) return ($("#np-err").textContent = msg(r)); ir("/p/" + oculta); });
      (function probar() {
        var slug = base(nombre) + (intento ? "-" + (intento + 1) : "");
        if (slug.length < 3) slug = (slug + "-prod").slice(0, 40);
        rpc("tk_a_crear_productora", { p_nombre: nombre, p_slug: slug }).then(function (r) {
          if (!r.ok && (r.error === "slug_ocupado" || r.error === "slug_invalido") && intento < 20 && nombre.trim().length >= 2) { intento++; return probar(); }
          b.disabled = false;
          if (!r.ok) { $("#np-err").textContent = msg(r); return; }
          ir("/p/" + r.id);
        });
      })();
    };
  }

  // ---------- productora: eventos y ajustes ----------
  var ESTADOS = { borrador: ["Borrador", "bor"], pagado: ["Pagado", "pub"], publicado: ["Activo", "pub"], finalizado: ["Finalizado", "fin"] };
  function estadoDe(e) { var fin = e.hasta || e.fecha; return e.estado_pub === "publicado" && fin && new Date(fin) < new Date() ? "finalizado" : (e.estado_pub || "borrador"); }
  function estadoTxt(e) { var x = ESTADOS[estadoDe(e)] || ESTADOS.borrador; return '<span class="est est-' + x[1] + '">' + x[0] + "</span>"; }
  function vProductora(id) {
    cargando();
    Promise.all([rpc("tk_a_productora", { p_productora: id }), rpc("tk_a_eventos", { p_productora: id })]).then(function (rs) {
      var P = rs[0], E = rs[1];
      if (!P.ok) return poner(cab(barraUsuario(["/inicio", "Inicio"])) + '<main class="cont"><p class="aviso mal">' + h(msg(P)) + "</p></main>");
      var duena = P.rol === "duena";
      var evs = (E.eventos || []).map(function (e) {
        return '<a class="tarj link" href="/ev/' + e.id + '" data-ir><div class="fila" style="align-items:flex-start;gap:14px">' +
          (e.imagen_url ? '<img class="flyer" src="' + h(e.imagen_url) + '" alt="">' : '<div class="flyer"></div>') +
          '<div class="col" style="gap:4px;flex:1;min-width:0"><div class="fila ent"><b>' + h(e.titulo) + "</b>" + estadoTxt(e) + "</div>" +
          '<span class="chico">' + (e.fecha ? h(fecha(e.fecha)) + (e.lugar ? " · " + h(e.lugar) : "") : "Sin fecha") + "</span>" +
          '<span class="chico">' + e.organizadores + " organizadores" + (e.pendientes ? " · <b style=\"color:var(--rojo)\">" + e.pendientes + " por aprobar</b>" : "") +
          " · " + e.invitados + (e.lugares ? " de " + e.lugares : "") + " invitados</span></div></div></a>";
      }).join("");
      var engranaje = duena ? '<a class="icono" style="color:#D8CCE2" href="/p/' + id + '/config" data-ir title="Configuración" aria-label="Configuración"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></a>' : "";
      poner(cab(barraUsuario(["/inicio", "Inicio"], P.logo_url) + '<div class="fila ent"><h1>' + h(P.nombre) + "</h1>" + engranaje + "</div>") +
        '<main class="cont">' +
        '<section class="col"><div class="fila ent"><h2>Tus eventos</h2>' + (duena ? '<button class="btn chico" id="pe-nuevo" style="color:#fff">+ Nuevo evento</button>' : "") + "</div>" +
        '<div class="tarj oculto" id="pe-form"><label>Nombre del evento<input id="pe-t" maxlength="120" placeholder="Ej.: Fiesta de egresados · Promo 2026"></label>' +
        '<div class="fila"><button class="btn" id="pe-crear">Crear</button><button class="btn txt" id="pe-cancel">Cancelar</button></div><p class="error" id="pe-err"></p></div>' +
        (evs || '<div class="tarj vacio">Todavía no tenés eventos.' + (duena ? " Creá el primero con «+ Nuevo evento»." : "") + "</div>") + "</section>" +
        "</main>");
      if (!duena) return;
      $("#pe-nuevo").onclick = function () { ir("/nuevo"); };
      $("#pe-cancel").onclick = function () { $("#pe-form").classList.add("oculto"); };
      $("#pe-crear").onclick = function () {
        var b = this; b.disabled = true;
        rpc("tk_a_crear_evento", { p_productora: id, p_titulo: $("#pe-t").value }).then(function (r) { b.disabled = false; if (!r.ok) return ($("#pe-err").textContent = msg(r)); ir("/ev/" + r.id + "/datos"); });
      };
    });
  }
  function vConfigProductora(id) {   // configuración de la productora: datos y puerta (staff)
    cargando();
    rpc("tk_a_productora", { p_productora: id }).then(function (P) {
      if (!P.ok) return poner(cab(barraUsuario(["/inicio", "Inicio"])) + '<main class="cont"><p class="aviso mal">' + h(msg(P)) + "</p></main>");
      var puerta = APP.replace(/^https?:\/\//, "") + "/puerta";
      poner(cab(barraUsuario(["/p/" + id, P.nombre], P.logo_url) + "<h1>Configuración</h1>") +
        '<main class="cont ang">' +
        '<section class="tarj"><h2>Productora</h2><div class="res-f"><span>Nombre</span><b>' + h(P.nombre) + '</b></div><div class="res-f"><span>Dirección web</span><b>' + h(P.slug) + "</b></div>" +
        '<div class="res-f"><span>Logo</span><div class="fila" style="gap:10px">' + (P.logo_url ? '<img class="logo-conf" id="pl-img" src="' + h(P.logo_url) + '" alt="">' : "") +
        (P.rol === "duena" ? '<label class="btn sec chico" style="flex-direction:row">' + (P.logo_url ? "Cambiar" : "Elegir imagen") + '<input type="file" id="pl-f" accept="image/png,image/jpeg,image/webp" class="oculto"></label>' +
          (P.logo_url ? '<button class="btn txt" id="pl-x">Quitar</button>' : "") : (P.logo_url ? "" : "–")) + "</div></div></section>" +
        (P.rol === "duena" ? '<section class="tarj"><h2>Puerta</h2><div class="res-f"><span>Link de puerta</span><b><a href="/puerta?p=' + h(P.slug) + '" data-ir>' + h(puerta) + "</a></b></div>" +
          '<label>PIN de puerta<input id="pp-pin" inputmode="numeric" maxlength="6" placeholder="' + (P.pin_puerta ? "••••" : "4 a 6 números") + '"></label>' +
          '<button class="btn sec" id="pp-ok">Guardar PIN</button><p class="error" id="pp-err"></p></section>' : "") +
        "</main>");
      function logo(u) { rpc("tk_a_logo_productora", { p_productora: id, p_url: u }).then(function (r) { if (!r.ok) return toast(msg(r)); toast(u ? "Logo actualizado" : "Logo quitado"); vConfigProductora(id); }); }
      if ($("#pl-f")) $("#pl-f").onchange = function () {
        var f = this.files[0]; if (!f) return;
        if (f.size > 5 * 1024 * 1024) return toast("La imagen pesa más de 5 MB.");
        toast("Subiendo imagen…");
        subir(id, f).then(function (u) { if (!u) return toast("No se pudo subir la imagen."); logo(u); });
      };
      if ($("#pl-x")) $("#pl-x").onclick = function () { logo(""); };
      if ($("#pp-ok")) $("#pp-ok").onclick = function () {
        rpc("tk_a_pin_puerta", { p_productora: id, p_pin: $("#pp-pin").value.trim() }).then(function (r) { if (!r.ok) return ($("#pp-err").textContent = msg(r)); toast("PIN de puerta guardado"); vConfigProductora(id); });
      };
    });
  }

  // ---------- evento (productora) ----------
  var PRECIOS = [[200, 167000], [400, 251000], [700, 334000], [1e9, 418000]];   // USD 100/150/200/250 · pesos redondeados a $1.000
  function precio(n) { for (var i = 0; i < PRECIOS.length; i++) if (n <= PRECIOS[i][0]) return i; return 3; }
  function pesos(n) { return "$" + Math.round(n).toLocaleString("es-AR"); }
  function mensajeOrg(E, link) {   // invitación a organizar: el mismo texto para «Copiar» y «Compartir por WhatsApp»
    var cfg = E.config, l = E.lugar || {};
    return ["Hola, te sumo para organizar *" + pub(E) + "*.",
      [E.fecha ? fecha(E.fecha) : "", l.nombre || ""].filter(Boolean).join(" · "),
      "Vas a poder cargar a tus invitados y mandarles la entrada por " + (cfg.envio === "mail" ? "mail" : "WhatsApp") + "." +
        (cfg.modo === "cada_uno" && cfg.cupo_organizador ? " Tenés " + cfg.cupo_organizador + " entradas." : ""),
      "Anotate acá: " + link,
      "Te invita " + (E.productora && E.productora.nombre ? E.productora.nombre + ", con Taqui." : "Taqui.")].filter(Boolean).join("\n");
  }
  function pagarMp(ev, invitados, volver, mal, cupon) {   // a17: crea el pago y va al Checkout de Mercado Pago (a18: con cupón; si cubre todo, se activa ya)
    funcion("tk-a-pago", { accion: "iniciar", evento: ev, invitados: invitados || null, volver: volver || "publicar", cupon: cupon || null }).then(function (r) {
      if (r.ok && r.activado) { toast("Activado"); return vEvento(ev, "publicar"); }
      if (r.ok && r.url) return (location.href = r.url);
      mal(msg(r));
    });
  }
  function vEvento(id, tab) {
    cargando();
    var pg = new URLSearchParams(location.search).get("pago");   // a17: vuelta de Mercado Pago
    if (pg) {
      history.replaceState(null, "", location.pathname);
      return funcion("tk-a-pago", { accion: "verificar", pago: pg }).then(function (r) {
        if (r.estado === "aprobado") toast("Pago aprobado");
        vEvento(id, tab);
        if (r.estado && r.estado !== "aprobado") setTimeout(function () { var e = $("#pu-err") || $("#d-err"); if (e) e.textContent = ERR[r.estado === "rechazado" ? "pago_rechazado" : "pago_pendiente"]; }, 400);
      });
    }
    rpc("tk_a_evento", { p_espectaculo: id }).then(function (E) {
      if (!E.ok) return poner(cab(barraUsuario(["/inicio", "Inicio"])) + '<main class="cont"><p class="aviso mal">' + h(msg(E)) + "</p></main>");
      var duena = E.rol === "duena";
      var modo = E.config.modo, solo = modo ? modo === "yo" : E.config.otros_organizadores === false;
      var tabs = duena ? [["datos", "1 · Datos"], ["entradas", "2 · Entradas"], ["publicar", "3 · Activar"]].concat(solo ? [["invitados", "Invitados"]] :
        modo ? [["invitados", "Invitados"], ["organizadores", "Organizadores"]] : [["organizadores", "Organizadores"]]) : [["organizadores", "Organizadores"]];   // v0.8.2: la lista de quien creó el evento es una pestaña más
      if (tab === "opciones") tab = "entradas";
      if (!tabs.some(function (t) { return t[0] === tab; })) tab = duena && completo(E, "datos") && completo(E, "entradas") ? "publicar" : tabs[0][0];   // con Datos y Entradas completos, se abre en Publicar
      var s = E.seguimiento;
      var est = estadoDe(E);
      poner(cabEv(E.imagen_url, barraUsuario(E.productora.oculta ? ["/inicio", "Inicio"] : ["/p/" + E.productora.id, E.productora.nombre], E.productora.oculta ? null : E.productora.logo_url) +
        '<div class="fila ev-fila">' + (E.imagen_url ? '<img class="flyer ev" src="' + h(E.imagen_url) + '" alt="">' : "") +
        '<div class="col ev-tit est-borde-' + (ESTADOS[est] || ESTADOS.borrador)[1] + '">' + estadoTxt(E) + "<h1>" + h(E.titulo) + '</h1><span class="sub">' + (E.fecha ? h(fechaR(E.fecha, E.hasta)) + (E.lugar ? " · " + h(E.lugar.nombre) : "") : "Sin fecha") + "</span></div></div>" +
        (E.estado_pub !== "publicado" || solo || !s.pendientes ? "" : '<div class="nums"><a href="/ev/' + id + '/organizadores" data-ir><b>' + s.pendientes + "</b><span>por aprobar</span></a></div>") +   // v0.9: los números del evento están en Invitados; acá solo el aviso de organizadores esperando
        '<nav class="tabs">' + tabs.map(function (t) { return '<a href="' + (t[2] || "/ev/" + id + "/" + t[0]) + '" data-ir class="' + (t[0] === tab ? "act" : "") + '">' + t[1] + avance(E, t[0]) + "</a>"; }).join("") + "</nav>", tab === "invitados") +
        '<main class="cont' + (tab === "invitados" ? " lista-ancha" : "") + '" id="ev-cuerpo"></main>');
      ({ datos: tDatos, organizadores: tOrganizadores, entradas: tOpciones, publicar: tPublicar, invitados: function (E, c) { vMiLista(E.id, c); } })[tab](E, $("#ev-cuerpo"));
    });
  }
  function avance(E, tab) {   // ✓ si el paso tiene lo necesario para publicar; punto amarillo si falta algo
    var cfg = E.config, ok;
    if (tab === "datos") ok = !!(E.titulo && E.fecha && E.lugar && E.cupo_total);
    else if (tab === "entradas") ok = cfg.modo ? cfg.envio != null && cfg.cierre_dias != null && (cfg.modo !== "cada_uno" || !!cfg.personas) :
      cfg.otros_organizadores != null && cfg.envio != null && cfg.cierre_dias != null && (cfg.otros_organizadores === false || !!cfg.cupo_organizador);
    else if (tab === "publicar") { if (E.estado_pub !== "publicado") return ""; ok = true; }
    else return "";
    return ok ? ' <span class="av ok" aria-label="Completo"></span>' : ' <span class="av pend" aria-label="Falta completar"></span>';
  }
  function completo(E, tab) { return avance(E, tab).indexOf("av ok") >= 0; }
  function tDatos(E, c) {
    var l = aLocal(E.fecha), cfg = E.config;
    c.innerHTML = '<section class="tarj"><h2>El evento</h2>' +
      '<label>Nombre <span class="info" tabindex="0" aria-label="Se ve en el mail, el mensaje de WhatsApp y la entrada" data-tip="Se ve en: mail · WhatsApp · entrada">i</span><input id="d-t" maxlength="120" value="' + h(E.titulo) + '"></label>' +
      '<label>Dress code <span class="op">(opcional)</span><input id="d-dc" maxlength="80" value="' + h(cfg.dress_code || "") + '" placeholder="Ej.: Formal"></label>' +
      '<div class="col"><span style="font-size:13px;font-weight:700;color:var(--vio)">Flyer <span class="op" style="font-weight:400;color:var(--gris)">(vertical 4:5, JPG o PNG, hasta 10 MB)</span></span>' +
      '<div class="fila">' + '<img class="flyer' + (E.imagen_url ? "" : " oculto") + '" id="d-prev" src="' + h(E.imagen_url || "") + '" alt="Flyer actual"><div class="flyer' + (E.imagen_url ? " oculto" : "") + '" id="d-prev0"></div>' +
      '<label class="btn sec chico" style="flex-direction:row">Elegir imagen<input type="file" id="d-img" accept="image/png,image/jpeg,image/webp" class="oculto"></label>' +
      '<button class="btn txt' + (E.imagen_url ? "" : " oculto") + '" id="d-img-x">Quitar</button></div></div></section>' +
      '<section class="tarj"><h2>Fecha, lugar y cantidad de invitados</h2>' +
      '<label>Día<input type="date" id="d-f" value="' + l.f + '"></label>' +
      '<div class="dos"><label>Desde<input type="time" id="d-h" value="' + l.h + '"></label><label>Hasta <span class="op">(opcional)</span> <span class="chipm oculto" id="d-mas">+1 día</span><input type="time" id="d-h2" value="' + aLocal(E.hasta).h + '"></label></div>' +
      '<label>Lugar<input id="d-ln" maxlength="120" value="' + h(E.lugar ? E.lugar.nombre : "") + '" placeholder="Ej.: Salón Los Aromos"></label>' +
      '<label>Dirección<input id="d-ld" maxlength="200" value="' + h(E.lugar ? E.lugar.direccion || "" : "") + '" placeholder="Calle, número, localidad"></label>' +
      '<label>Cantidad total de invitados<input type="number" id="d-c" min="1" max="5000" value="' + (E.cupo_total || "") + '" placeholder="Ej.: 300"></label>' +
      '</section>' +
      '<button class="btn lleno" id="d-ok">Guardar</button><p class="error" id="d-err"></p>';
    var img;
    $("#d-img").onchange = function () {
      var f = this.files[0]; if (!f) return;
      if (f.size > 10 * 1024 * 1024) return toast("La imagen pesa más de 10 MB.");
      toast("Subiendo imagen…");
      subir(E.productora.id, f, true).then(function (u) {   // el flyer sube con su copia chica para WhatsApp
        if (!u) return toast("No se pudo subir la imagen.");
        rpc("tk_a_config_evento", { p_espectaculo: E.id, p_cambios: { imagen_url: u } }).then(function (r) { if (!r.ok) return toast(msg(r)); toast("Flyer actualizado"); flyer(u); });
      });
    };
    function flyer(u) {   // actualiza solo la vista previa: no se pierde lo que se está escribiendo
      $("#d-prev").src = u || ""; $("#d-prev").classList.toggle("oculto", !u); $("#d-prev0").classList.toggle("oculto", !!u); $("#d-img-x").classList.toggle("oculto", !u);
    }
    $("#d-img-x").onclick = function () { rpc("tk_a_config_evento", { p_espectaculo: E.id, p_cambios: { imagen_url: "" } }).then(function (r) { if (!r.ok) return toast(msg(r)); flyer(""); }); };
    function masDia() { var a = $("#d-h").value, z = $("#d-h2").value; $("#d-mas").classList.toggle("oculto", !(a && z && z <= a)); }
    $("#d-h").addEventListener("input", masDia); $("#d-h2").addEventListener("input", masDia); masDia();
    $("#d-ok").onclick = function () {
      var b = this, err = $("#d-err"); err.textContent = ""; b.disabled = true;
      rpc("tk_a_config_evento", { p_espectaculo: E.id, p_cambios: { titulo: $("#d-t").value, dress_code: $("#d-dc").value } }).then(function (r) {
        if (!r.ok) { b.disabled = false; err.textContent = msg(r); return; }
        var f = deLocal($("#d-f").value, $("#d-h").value), n = $("#d-ln").value.trim(), cant = parseInt($("#d-c").value, 10);
        if (!$("#d-f").value && !$("#d-h").value && !n && !cant) { b.disabled = false; toast("Guardado"); return ir("/ev/" + E.id + (completo(E, "entradas") ? "/publicar" : "/entradas")); }
        if (!f) { b.disabled = false; err.textContent = "Completá día y hora."; return; }
        if (!n) { b.disabled = false; err.textContent = ERR.lugar_invalido; return; }
        if (!cant) { b.disabled = false; err.textContent = ERR.cupo_invalido; return; }
        var h1 = $("#d-h").value, h2 = $("#d-h2").value, mins = null;
        if (h2) { mins = (parseInt(h2.slice(0, 2), 10) * 60 + parseInt(h2.slice(3), 10)) - (parseInt(h1.slice(0, 2), 10) * 60 + parseInt(h1.slice(3), 10)); if (mins <= 0) mins += 1440; }   // fin después de medianoche
        rpc("tk_a_configurar_fecha", { p_espectaculo: E.id, p_fecha: f, p_lugar: { nombre: n, direccion: $("#d-ld").value.trim() }, p_cupo_total: cant }).then(function (r2) {
          if (!r2.ok && r2.error === "pagar_diferencia") {   // a17: subir de tramo con el evento ya pagado
            b.disabled = false; err.innerHTML = "";
            err.appendChild(document.createTextNode(cant + " invitados: diferencia " + pesos(r2.monto) + " "));
            var bp = document.createElement("button"); bp.className = "btn chico"; bp.id = "d-dif"; bp.style.color = "#fff"; bp.textContent = "Pagar con Mercado Pago"; err.appendChild(bp);
            bp.onclick = function () { bp.disabled = true; pagarMp(E.id, cant, "datos", function (m) { bp.disabled = false; err.textContent = m; }); };
            return;
          }
          if (!r2.ok) { b.disabled = false; err.textContent = msg(r2); return; }
          return rpc("tk_a_hasta", { p_espectaculo: E.id, p_minutos: mins }).then(function (r3) {
            if (!r3.ok) { b.disabled = false; err.textContent = msg(r3); return; }
            var cfg = E.config;   // a15: si cambió el total, se recalculan las entradas por persona
            return (cfg.modo ? rpc("tk_a_modo", { p_espectaculo: E.id, p_modo: cfg.modo, p_personas: cfg.modo === "cada_uno" ? cfg.personas : null }) : Promise.resolve({ ok: true })).then(function () {
              b.disabled = false; toast("Guardado"); ir("/ev/" + E.id + (completo(E, "entradas") ? "/publicar" : "/entradas"));   // con Entradas completo, sigue a Publicar
            });
          });
        });
      });
    };
  }
  function tOrganizadores(E, c) {
    var link = APP + "/i/" + E.inscripcion_token;
    if (E.estado_pub !== "publicado") {
      c.innerHTML = '<section class="tarj"><h2>Organizadores</h2><p class="aviso">Disponible al activar</p>' +
        (E.rol === "duena" ? '<a class="btn sec" href="/ev/' + E.id + '/publicar" data-ir>Ir a Activar</a>' : "") + "</section>";
      return;
    }
    c.innerHTML = '<section class="tarj" id="o-rep"></section><section class="tarj"><h2>Link para los organizadores</h2>' + (E.estado_pub !== "publicado" ? '<p class="aviso">Activo al publicar</p>' : "") +
      '<div class="copiar"><input readonly value="' + h(link) + '" id="o-l"><button class="btn sec chico" id="o-cp">Copiar</button></div>' +
      '<a class="btn wa" target="_blank" rel="noopener" href="' + h(waUrl("", mensajeOrg(E, link))) + '">Compartir por WhatsApp</a></section>' +
      '<section class="tarj"><div class="fila ent"><h2>Organizadores</h2><button class="btn sec chico oculto" id="o-todos"></button></div><div class="lista" id="o-lista"><div class="vacio">Cargando…</div></div></section>';
    $("#o-cp").onclick = function () { var i = $("#o-l"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(mensajeOrg(E, link)) : Promise.reject()).then(function () { toast("Mensaje copiado"); }, function () { document.execCommand("copy"); toast("Link copiado"); }); };
    var duena = E.rol === "duena";
    function cargar() {
      rpc("tk_a_organizadores", { p_espectaculo: E.id }).then(function (r) {
        if (!r.ok) return ($("#o-lista").innerHTML = '<p class="aviso mal">' + h(msg(r)) + "</p>");
        var L = r.organizadores, pend = L.filter(function (o) { return o.estado === "pendiente"; }).length;
        var activos = L.filter(function (o) { return o.estado !== "rechazado"; }), asign = activos.reduce(function (a, o) { return a + o.cupo; }, 0);
        var aprob = L.filter(function (o) { return o.estado === "aprobado"; }), libres = (E.cupo_total || 0) - asign, extra = aprob.length ? Math.floor(Math.max(0, libres) / aprob.length) : 0;
        var modo = E.config.modo, comun = modo === "varios" || modo === "yo";   // a15: un solo total, sin cupo por organizador
        if (modo) {
          var otros = activos.filter(function (o) { return !o.creador; }), yo = L.filter(function (o) { return o.creador; })[0];
          var cargTot = activos.reduce(function (a, o) { return a + o.cargados; }, 0), num = function (b, t, col) { return "<div><b" + (col ? ' style="color:' + col + '"' : "") + ">" + b + '</b><span style="color:var(--gris)">' + t + "</span></div>"; };
          $("#o-rep").classList.toggle("oculto", comun);   // v0.9: entre varios los números están en Invitados
          $("#o-rep").innerHTML = comun ? "" : '<h2>Entradas</h2><div class="nums" style="color:var(--osc)">' + num(E.cupo_total || 0, "en total") +
            (comun ? "" :
              num(otros.reduce(function (a, o) { return a + o.cupo; }, 0), "asignadas a " + otros.length + (otros.length === 1 ? " persona" : " personas")) + num(yo ? yo.cupo : 0, "para vos")) + "</div>";
          aprob = []; extra = 0;
        }
        if (!modo) $("#o-rep").innerHTML = '<h2>Reparto de entradas</h2><div class="nums" style="color:var(--osc)"><div><b>' + (E.cupo_total || 0) + '</b><span style="color:var(--gris)">en total</span></div><div><b>' + asign + '</b><span style="color:var(--gris)">asignadas a ' + activos.length + ' organizadores</span></div><div><b style="color:' + (libres < 0 ? "var(--rojo)" : "inherit") + '">' + libres + '</b><span style="color:var(--gris)">' + (libres < 0 ? "de más" : "sin asignar") + "</span></div></div>" +
          (duena && extra >= 1 ? '<button class="btn sec" id="o-rep-ok">Repartir las ' + libres + ' entre los ' + aprob.length + ' aprobados (+' + extra + " c/u)</button>" : "") +
          (duena ? '' : "");
        if ($("#o-rep-ok")) $("#o-rep-ok").onclick = function () {
          this.disabled = true;
          Promise.all(aprob.map(function (o) { return rpc("tk_a_cupo_organizador", { p_espectaculo: E.id, p_elenco: o.id, p_cupo: Math.min(5000, o.cupo + extra) }); }))
            .then(function (rs) { var mal = rs.filter(function (x) { return !x.ok; }); toast(mal.length ? msg(mal[0]) : "Entradas repartidas"); cargar(); });
        };
        $("#o-todos").textContent = "Aprobar todos (" + pend + ")"; $("#o-todos").classList.toggle("oculto", pend < 2);
        var fila = function (o) {   // v0.9: solo configuración; los números están en la pestaña Invitados
          var est = o.estado === "pendiente" ? '<span class="st pen">Por aprobar</span>' : o.estado === "rechazado" ? '<span class="st">Rechazado</span>' : '<span class="st env">Aprobado</span>';
          return '<tr class="item" data-id="' + o.id + '"><td><b>' + h(o.creador ? "Vos" : o.nombre) + '</b><span class="sub-cel" style="display:block">' + h(o.email || "") + "</span></td>" +
            (comun ? "" : '<td class="num">' + (o.estado === "aprobado" ? o.cupo + " entradas" : "") + "</td>") + "<td>" + est + '</td><td class="ac">' +
            (o.estado !== "aprobado" && duena ? '<button class="btn chico" data-ap="aprobado" style="color:#fff">Aprobar</button>' : "") +
            (o.estado === "pendiente" && duena ? '<button class="btn sec chico" data-ap="rechazado">No</button>' : "") +
            (o.estado === "aprobado" && duena && !comun && !o.creador ? '<button class="icono" data-cupo="' + o.cupo + '" title="Cambiar entradas" aria-label="Cambiar entradas"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg></button>' : "") + "</td></tr>";
        };
        $("#o-lista").innerHTML = L.length ? '<table class="tabla org"><tbody>' + L.map(fila).join("") + "</tbody></table>"
          : '<div class="vacio">Todavía no se anotó nadie.</div>';
      });
    }
    $("#o-lista").onclick = function (e) {
      var it = e.target.closest(".item"); if (!it) return; var oid = it.getAttribute("data-id");
      var ap = e.target.closest("[data-ap]"), cu = e.target.closest("[data-cupo]");
      if (ap) rpc("tk_a_aprobar", { p_espectaculo: E.id, p_ids: [oid], p_decision: ap.getAttribute("data-ap") }).then(function (r) { if (!r.ok) toast(msg(r)); pintar(); });   // pintar: también el aviso «por aprobar» del encabezado
      if (cu) {
        var n = prompt("Entradas de este organizador" + (E.config.organizador_entra !== false ? " (incluye la suya)" : ""), cu.getAttribute("data-cupo"));
        if (n == null) return;
        rpc("tk_a_cupo_organizador", { p_espectaculo: E.id, p_elenco: oid, p_cupo: parseInt(n, 10) || null }).then(function (r) { if (!r.ok) toast(msg(r)); cargar(); });
      }
    };
    $("#o-todos").onclick = function () { rpc("tk_a_aprobar", { p_espectaculo: E.id, p_ids: null, p_decision: "aprobado" }).then(function (r) { if (!r.ok) toast(msg(r)); else toast("Aprobados"); pintar(); }); };
    cargar();
  }
  function tOpciones(E, c) {
    var cfg = E.config, cp = cfg.campos || {};
    var modo = cfg.modo || (cfg.otros_organizadores === false ? "yo" : cfg.otros_organizadores === true ? "cada_uno" : null);   // eventos anteriores a a15: se deduce
    function sel(k, t, fijo) {   // fila: dato + No / Opcional / Obligatorio; fijo = valor que no se puede cambiar
      var v = fijo ? (fijo === true ? "obligatorio" : fijo) : cp[k] || "no";
      return '<div class="campo"><span>' + t + '</span><div class="seg" role="radiogroup" aria-label="' + t + '"' + (fijo ? "" : ' data-campo="' + k + '"') + ' data-valor="' + v + '">' +
        [["no", "No"], ["opcional", "Opcional"], ["obligatorio", "Obligatorio"]].map(function (o) {
          return '<button type="button" role="radio" data-v="' + o[0] + '" aria-checked="' + (v === o[0]) + '"' + (fijo ? " disabled" : "") + ">" + o[1] + "</button>"; }).join("") + "</div></div>";
    }
    var envio = cfg.envio || "whatsapp";   // sin elegir: WhatsApp por defecto
    function camposHtml() {   // por WhatsApp: celular obligatorio y mail opcional; por mail: al revés
      return sel("nombre", "Nombre", true) + sel("apellido", "Apellido", true) +
        (envio === "whatsapp" ? sel("celular", "Celular", true) + sel("email", "Mail", "opcional") : sel("email", "Mail", true) + sel("celular", "Celular")) +
        sel("dni", "DNI") + sel("responsable", "Adulto responsable");
    }
    var cierres = [[0, "El mismo día del evento"]]; [1, 2, 3, 5, 7, 10, 14, 21, 30].forEach(function (d) { cierres.push([-d, d + (d === 1 ? " día antes" : " días antes")]); });
    // v0.9: el cierre que vale es el que calcula la base (E.cierre); las opciones que ya pasaron no se pueden elegir
    var base0 = E.fecha ? Date.parse(aLocal(E.fecha).f + "T00:00:00-03:00") : null, cierreDe = function (d) { return base0 + (d + 1) * 86400000; };
    var dSel = E.cierre && base0 ? Math.round((Date.parse(E.cierre) - base0) / 86400000) - 1 : cfg.cierre_dias;
    var yaCerro = E.cierre && Date.parse(E.cierre) <= Date.now();
    var total = E.cupo_total || 0;
    c.innerHTML = '<section class="tarj"><h2>Entradas</h2>' +
      (total ? '<div class="fila ent"><span style="font-family:Fredoka,Nunito,sans-serif;font-size:34px;font-weight:600">' + total + ' <span class="chico" style="font-size:14px">entradas en total</span></span><a href="/ev/' + E.id + '/datos" data-ir class="chico">Cambiar</a></div>'
        : '<div class="fila ent"><span>Entradas en total</span><a href="/ev/' + E.id + '/datos" data-ir class="falta">Falta completar</a></div>') +
      '<div class="col" style="gap:6px"><span class="et">Cómo se invita</span>' + modosHtml(modo) + "</div>" +
      '<div class="dos' + (modo === "cada_uno" ? "" : " oculto") + '" id="op-pp"><label>Personas<input type="number" id="op-p" min="1" max="2000" inputmode="numeric" value="' + (cfg.personas || "") + '"></label>' +
      '<div class="calc"><span class="et">Entradas por persona</span><b id="op-cpp"></b></div></div></section>' +
      '<section class="tarj"><h2>Cierre de listas</h2>' +
      '<select id="op-ci" aria-label="Cierre de listas">' + cierres.map(function (o) { var pas = base0 && cierreDe(o[0]) <= Date.now() && o[0] !== dSel; return '<option value="' + o[0] + '"' + (o[0] === dSel ? " selected" : "") + (pas ? " disabled" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
      (yaCerro ? '<p class="error" id="op-ci-av">La lista cerró el ' + dia(new Date(Date.parse(E.cierre) - 1).toISOString()) + "</p>" : "") + "</section>" +
      '<section class="tarj"><h2>Envío de entradas</h2><div class="canal" id="op-envio" role="radiogroup" aria-label="Envío de entradas">' +
        '<button type="button" role="radio" data-envio="whatsapp" aria-checked="' + (envio === "whatsapp") + '">' + ICO_WA + " WhatsApp</button>" +
        '<button type="button" role="radio" data-envio="mail" aria-checked="' + (envio === "mail") + '">' + ICO_MAIL + " Mail</button></div></section>" +
      '<section class="tarj"><h2>Datos de cada invitado</h2><div class="campos" id="op-campos">' + camposHtml() + "</div></section>" +
      '<button class="btn lleno" id="op-ok">Guardar</button><p class="error" id="op-err"></p>';
    function porPersona() { var n = parseInt($("#op-p").value, 10); $("#op-cpp").textContent = total && n > 0 ? Math.max(1, Math.floor(total / n)) : "–"; }
    $("#op-p").addEventListener("input", porPersona); porPersona();
    c.addEventListener("click", function (e) {
      var en = e.target.closest("[data-envio]");
      if (en) {   // cambia el canal: guarda lo elegido en las filas editables y vuelve a armar los datos del invitado
        $$("[data-campo]", c).forEach(function (g) { cp[g.getAttribute("data-campo")] = g.getAttribute("data-valor"); });
        envio = en.getAttribute("data-envio"); $$("[data-envio]", c).forEach(function (x) { x.setAttribute("aria-checked", x === en); });
        $("#op-campos").innerHTML = camposHtml(); return;
      }
      var mo = e.target.closest("[data-modo]");
      if (mo) { modo = mo.getAttribute("data-modo"); $$("[data-modo]", c).forEach(function (x) { x.setAttribute("aria-checked", x === mo); }); $("#op-pp").classList.toggle("oculto", modo !== "cada_uno"); return; }
      var b = e.target.closest(".seg button"); if (!b || b.disabled) return; var g = b.parentNode;
      g.setAttribute("data-valor", b.getAttribute("data-v")); $$("button", g).forEach(function (x) { x.setAttribute("aria-checked", x === b); });
    });
    $("#op-ok").onclick = function () {
      var err = function (r) { $("#op-err").textContent = msg(r); };
      if (!modo) return err({ error: "modo_falta" });
      var pers = parseInt($("#op-p").value, 10);
      if (modo === "cada_uno" && !(pers > 0)) return err({ error: "personas_invalido" });
      var campos = {}; $$("[data-campo]", c).forEach(function (g) { campos[g.getAttribute("data-campo")] = g.getAttribute("data-valor"); });
      rpc("tk_a_config_evento", { p_espectaculo: E.id, p_cambios: { cierre_dias: parseInt($("#op-ci").value, 10), campos: campos, envio: envio } }).then(function (r) {
        if (!r.ok) return err(r);
        return rpc("tk_a_modo", { p_espectaculo: E.id, p_modo: modo, p_personas: modo === "cada_uno" ? pers : null }).then(function (r2) {
          if (!r2.ok) return err(r2);
          toast("Guardado"); ir("/ev/" + E.id + "/publicar");
        });
      });
    };
  }
  function tPublicar(E, c) {
    var Pg = E.pago || {};   // a17: escala en pesos desde la base (tk_a_tarifas)
    if (Pg.tarifas && Pg.tarifas.length) PRECIOS = Pg.tarifas.map(function (t) { return [t.hasta, +t.precio]; });
    var i = precio(E.cupo_total || 0), listo = !!(E.fecha && E.lugar && E.cupo_total);
    var aPagar = Pg.a_pagar != null ? +Pg.a_pagar : PRECIOS[i][1];
    var cfg = E.config, falta = '<span class="falta">Falta completar</span>';
    var cp = cfg.campos || {};
    var modo = cfg.modo, solo = modo ? modo === "yo" : cfg.otros_organizadores === false, l = E.lugar || {};
    var ICONOS = {   // trazo simple, color del texto
      fecha: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
      lugar: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
      dress: '<path d="M12 6.5a1.8 1.8 0 1 1 1.8-1.8c0 1-.8 1.4-1.8 2.1V8l8.2 6.3c.9.7.4 2-.7 2H4.5c-1.1 0-1.6-1.3-.7-2L12 8"/>'
    };
    var dato = function (ic, b, sub) { return '<div class="dato"><i aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONOS[ic] + "</svg></i><div><b>" + b + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</div></div>"; };
    var caja = function (n, t) { return '<div class="stat"><b>' + n + "</b><span>" + t + "</span></div>"; };
    var editar = function (tab) { return '<a class="edit" href="/ev/' + E.id + "/" + tab + '" data-ir>Editar</a>'; };
    var hr = E.hasta ? fechaR(E.fecha, E.hasta).split(" · ")[1] : E.fecha ? fecha(E.fecha).split(" · ")[1] : "";
    var porWa = cfg.envio === "whatsapp", cpR = Object.assign({}, cp, porWa ? { celular: "obligatorio", email: "opcional" } : { email: "obligatorio" });
    var etiquetas = ["Nombre", "Apellido"].map(function (t) { return '<span class="chipm">' + t + "</span>"; }).concat(
      [["celular", "Celular"], ["email", "Mail"], ["dni", "DNI"], ["responsable", "Adulto responsable"]].map(function (x) { return [x[0], x[1], cpR[x[0]]]; }).filter(function (x) { return x[2] && x[2] !== "no"; })
        .map(function (x) { return '<span class="chipm' + (x[2] === "opcional" ? " op" : "") + '">' + x[1] + (x[2] === "opcional" ? " · opcional" : "") + "</span>"; })).join("");
    var cierre = E.cierre ? dia(E.cierre) : (cfg.cierre_dias === 0 ? "Mismo día" : -cfg.cierre_dias + " d antes");
    var libres = cfg.tope_organizadores && E.cupo_total ? Math.max(0, E.cupo_total - cfg.tope_organizadores * cfg.cupo_organizador) : null;
    c.innerHTML = '<section class="tarj"><div class="res-hero">' +
        (E.imagen_url ? '<img class="fly" src="' + h(E.imagen_url) + '" alt="">' : '<a class="fly vacio-fly" href="/ev/' + E.id + '/datos" data-ir>Flyer</a>') +
        '<div class="col" style="gap:14px"><div class="fila ent" style="align-items:flex-start"><h2 class="res-tit">' + h(E.titulo) + "</h2>" + editar("datos") + "</div>" +
        (E.fecha ? dato("fecha", h(fechaLarga(E.fecha)), h(hr)) : dato("fecha", falta)) +
        (E.lugar ? dato("lugar", h(l.nombre), l.direccion ? h(l.direccion) : "") : dato("lugar", falta)) +
        (cfg.dress_code ? dato("dress", h(cfg.dress_code), "Dress code") : "") +
        "</div></div></section>" +
      '<section class="tarj"><div class="fila ent"><h2>Entradas</h2>' + editar("entradas") + "</div>" +
        '<div class="stats">' + caja(E.cupo_total || "–", "entradas") +
          (modo === "cada_uno" ? caja(cfg.personas, "personas") + caja(cfg.cupo_organizador, "por persona") + caja(cierre, "cierre de listas") :
           solo || modo ? caja(cierre, "cierre de listas") :
            caja(cfg.tope_organizadores || "Sin tope", "organizadores") + caja(cfg.cupo_organizador, "por organizador") + caja(cierre, "cierre de listas")) + "</div>" +
        (modo ? '<div class="otros"><span>' + MODOS.filter(function (m) { return m[0] === modo; })[0][1] + "</span></div>" :
         cfg.otros_organizadores == null ? '<div class="otros"><span class="falta">Cómo se invita: falta completar</span></div>' :
          '<div class="otros">' + (solo ? "<span>Sin otros organizadores</span>" : "<span>Organizador " + (cfg.organizador_entra !== false ? "con" : "sin") + " entrada</span>" + (libres != null ? "<span>" + libres + " sin asignar</span>" : "")) + "</div>") +
        '<div class="fila" style="gap:8px"><span class="chico" style="font-weight:700">Envío de entradas</span>' + (cfg.envio ? '<span class="canal-res">' + (porWa ? ICO_WA + " WhatsApp" : ICO_MAIL + " Mail") + "</span>" : falta) + "</div>" +
        '<div class="fila" style="gap:8px;flex-wrap:wrap"><span class="chico" style="font-weight:700">Datos de cada invitado</span><div class="chips">' + etiquetas + "</div></div>" +
        '<a class="btn sec" href="/ev/' + E.id + '/vista" data-ir id="pu-vista">Vista previa de la entrada</a></section>' +
      '<section class="tarj"><h2>Tu paquete</h2><div class="plan"><div><div style="font-weight:800">' + ["Hasta 200 invitados", "De 201 a 400 invitados", "De 401 a 700 invitados", "Más de 700 invitados"][i] + '</div><span class="chico">Pago único por evento</span></div><b>' + pesos(PRECIOS[i][1]) + "</b></div>" +
        '<div class="otros">' + ["Hasta 200", "201–400", "401–700", "+700"].map(function (t, k) { return k === i ? "" : "<span>" + t + " · " + pesos(PRECIOS[k][1]) + "</span>"; }).join("") + "</div>" +
        (E.estado_pub === "borrador" && !(+Pg.pagado) ? '<div id="pu-cupon"><label>Cupón<div class="cup"><input id="pu-cup" maxlength="30" autocomplete="off"><button class="btn sec" id="pu-cup-ok">Aplicar</button></div></label></div>' : "") + "</section>" +
      (E.estado_pub === "publicado" ? '<p class="aviso ok">Evento activo</p>' :
        E.estado_pub === "pagado" ? '<button class="btn lleno" id="pu-ok"' + (listo ? "" : " disabled") + ">Activar</button>" :
        '<button class="btn lleno" id="pu-pagar"' + (listo && E.cupo_total ? "" : " disabled") + ">Pagar " + (E.cupo_total ? pesos(aPagar) + " " : "") + "y activar</button>") +
      '<p class="error" id="pu-err"></p>';
    var cupon = null;   // a18: cupón aplicado
    function pintarCupon(r) {
      cupon = r ? r.codigo : null;
      $(".plan b").classList.toggle("tach", !!r);
      $("#pu-cupon").innerHTML = r ? '<div class="cup-linea"><span>Cupón <b>' + h(r.codigo) + '</b> · <button class="btn txt" id="pu-cup-x">Quitar</button></span><b style="color:var(--verde)">− ' + pesos(r.descuento) + "</b></div>" +
          '<div class="cup-linea tot"><b>Total</b><b>' + pesos(r.total) + "</b></div>" :
        '<label>Cupón<div class="cup"><input id="pu-cup" maxlength="30" autocomplete="off"><button class="btn sec" id="pu-cup-ok">Aplicar</button></div></label>';
      $("#pu-pagar").textContent = r && !(+r.total) ? "Activar" : "Pagar " + pesos(r ? r.total : aPagar) + " y activar";
    }
    if ($("#pu-cupon")) $("#pu-cupon").addEventListener("click", function (e) {
      if (e.target.closest("#pu-cup-x")) { $("#pu-err").textContent = ""; return pintarCupon(null); }
      if (!e.target.closest("#pu-cup-ok")) return;
      var v = $("#pu-cup").value.trim(); if (!v) return;
      rpc("tk_a_cupon_ver", { p_espectaculo: E.id, p_codigo: v }).then(function (r) { if (!r.ok) return ($("#pu-err").textContent = msg(r)); $("#pu-err").textContent = ""; pintarCupon(r); });
    });
    if ($("#pu-pagar")) $("#pu-pagar").onclick = function () { var b = this; b.disabled = true; $("#pu-err").textContent = ""; pagarMp(E.id, null, "publicar", function (m) { b.disabled = false; $("#pu-err").textContent = m; }, cupon); };
    if ($("#pu-ok")) $("#pu-ok").onclick = function () { rpc("tk_a_publicar", { p_espectaculo: E.id }).then(function (r) { if (!r.ok) return ($("#pu-err").textContent = msg(r)); toast("Activado"); ir(E.config.otros_organizadores === false ? "/o/" + E.id : "/ev/" + E.id + "/organizadores"); }); };
  }

  // ---------- inscripción del organizador ----------
  function vInscripcion(tok) {
    cargando();
    rpc("tk_a_inscripcion_info", { p_token: tok }).then(function (I) {
      if (!I.ok) return poner(cab('<span class="marca">' + logoTaqui() + '</span>') + '<main class="cont ang"><p class="aviso mal">' + h(msg(I)) + "</p></main>");
      var ev = I.evento;
      var top = cabEv(ev.imagen_url, '<div class="fila ent"><span class="marca">' + (ev.productora ? h(ev.productora) : logoTaqui()) + "</span>" + (S ? '<button class="btn txt" style="color:#D8CCE2" data-salir>Salir</button>' : "") + "</div>" +
        '<div class="fila ev-fila">' + (ev.imagen_url ? '<img class="flyer ev" src="' + h(ev.imagen_url) + '" alt="">' : "") +
        '<div class="col" style="gap:4px"><h1>' + h(pub(ev)) + '</h1><span class="sub">' + (ev.fecha ? h(fecha(ev.fecha)) : "") + (ev.lugar ? " · " + h(ev.lugar) : "") + "</span></div></div>");
      var cuerpo;
      if (I.mi_estado === "aprobado") cuerpo = '<div class="vacio">Cargando…</div>';
      else if (I.mi_estado === "pendiente") cuerpo = '<p class="aviso"><b>' + h(I.mi_nombre) + "</b> · Pendiente de aprobación</p>";
      else if (I.mi_estado === "rechazado") cuerpo = '<p class="aviso mal">Inscripción rechazada</p>';
      else if (!I.abierta) cuerpo = '<p class="aviso mal">' + (I.motivo === "completo" ? "Sin lugar para más organizadores" : "Inscripción cerrada") + "</p>";
      var cupoRow = ev.modo === "varios" ? "" : '<div class="res-f"><span>Entradas por organizador</span><b>' + (ev.cupo_organizador || 6) + "</b></div>";
      if (!I.mi_estado && I.abierta && !S) cuerpo = '<div class="col"><h2>Inscripción de organizadores</h2>' + cupoRow + "</div>" + formLogin();
      else if (!cuerpo) cuerpo = '<div class="tarj"><h2>Inscripción de organizadores</h2>' + cupoRow + '<label>Nombre y apellido<input id="in-n" maxlength="80" autocomplete="name"></label><button class="btn lleno" id="in-ok">Anotarme</button><p class="error" id="in-err"></p></div>';
      poner(top + '<main class="cont ang">' + cuerpo + "</main>");
      if (I.mi_estado === "aprobado") rpc("tk_a_yo").then(function (y) {   // v0.9: ya aprobado → directo a la lista (quien creó el evento, a la pestaña Invitados)
        var o = (y.organizador_en || []).filter(function (x) { return x.evento === ev.titulo && x.estado === "aprobado"; })[0];
        if (!o) return;
        history.replaceState(null, "", o.creador ? "/ev/" + o.espectaculo_id + "/invitados" : "/o/" + o.espectaculo_id); pintar();
      });
      if (!I.mi_estado && I.abierta && !S) activarLogin(function () { vInscripcion(tok); });
      if ($("#in-ok")) $("#in-ok").onclick = function () {
        var b = this; b.disabled = true;
        rpc("tk_a_inscribirme", { p_token: tok, p_nombre: $("#in-n").value }).then(function (r) { b.disabled = false; if (!r.ok) return ($("#in-err").textContent = msg(r)); vInscripcion(tok); });
      };
    });
  }

  // ---------- organizador: mi lista ----------
  function vMiLista(ev, cont) {   // cont: dentro del evento (pestaña «Mis invitados» de quien lo creó), sin encabezado propio
    var ponerL = cont ? function (html) {   // en la pestaña: solo el cuerpo, sin encabezado ni <main>
      var m = html.indexOf("<main"); var cuerpo = m >= 0 ? html.slice(html.indexOf(">", m) + 1).replace(/<\/main>\s*$/, "") : html;
      cont.innerHTML = cuerpo;
    } : poner;
    if (!cont) cargando();
    Promise.all([rpc("tk_a_mi_lista", { p_espectaculo: ev }), rpc("tk_a_resumen_invitados", { p_espectaculo: ev }).catch(function () { return { ok: false }; })]).then(function (dos) {
      var L = dos[0], R = dos[1] && dos[1].ok ? dos[1] : null;   // R: totales por organizador (a19); sin a19 se arma solo con la lista propia
      if (!L.ok) return ponerL(cab(barraUsuario(["/inicio", "Inicio"])) + '<main class="cont ang"><p class="aviso mal">' + h(L.error === "no_inscripto" ? "No estás anotado como organizador de este evento." : msg(L)) + "</p></main>");
      var E = L.evento, cp = L.campos || {};
      var top = cabEv(E.imagen_url, barraUsuario(["/inicio", "Inicio"]) + '<div class="fila ev-fila">' + (E.imagen_url ? '<img class="flyer ev" src="' + h(E.imagen_url) + '" alt="">' : "") +
        '<div class="col" style="gap:4px"><h1>' + h(pub(E)) + '</h1><span class="sub">' + (E.fecha ? h(fecha(E.fecha)) : "") + (E.lugar ? " · " + h(E.lugar.nombre) : "") + "</span></div></div>" +
        (L.yo.estado === "aprobado" ? '<nav class="tabs"><a href="/o/' + ev + '" data-ir class="act">Invitados</a></nav>' : ""), true);   // v0.9: las mismas pestañas que quien creó el evento (solo la suya)
      if (L.yo.estado !== "aprobado") return ponerL(top + '<main class="cont ang"><p class="aviso' + (L.yo.estado === "rechazado" ? " mal" : "") + '">' +
        (L.yo.estado === "rechazado" ? "Inscripción rechazada" : "<b>" + h(L.yo.nombre) + "</b> · Pendiente de aprobación") + "</p></main>");
      var inv = L.invitados, pend = inv.filter(function (i) { return i.estado === "cargado"; }).length, lleno = L.usados >= L.cupo;
      var enviadas = inv.filter(function (i) { return i.estado === "enviada" || i.estado === "ingreso"; }).length;
      var campo = function (k, t, tipo, extra) { var m = cp[k] || "no"; if (m === "no") return ""; return '<label>' + t + (m === "opcional" ? ' <span class="op">(opcional)</span>' : "") + '<input data-dato="' + k + '" ' + (tipo || "") + (extra || "") + "></label>"; };
      var resp = (cp.responsable || "no") === "no" ? "" : '<label>Adulto responsable' + (cp.responsable === "opcional" ? ' <span class="op">(opcional)</span>' : "") + '<input data-dato="responsable_nombre" maxlength="80" placeholder="Nombre y apellido"></label>' +
        '<label>Teléfono del responsable<input data-dato="responsable_telefono" inputmode="tel" placeholder="11 5555-1234"></label>';
      var conDni = (cp.dni || "no") !== "no" || inv.some(function (i) { return i.dni; });
      var porWa = L.envio === "whatsapp", sinEnv = porWa ? "Por enviar" : "Sin enviar";
      var ESTADO = { cargado: [sinEnv, "pen", 0], enviada: ["Enviada", "env", 1], ingreso: ["Ingresó", "ing", 2] };
      var agenda = !!(navigator.contacts && navigator.contacts.select);   // Android (Chrome); iPhone solo si se activa en Safari
      var esIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      var cierreTxt = L.lista_cerrada ? (L.envio_cerrado ? "Evento en curso" : "Lista cerrada · envío habilitado") : "Cierre de lista: " + h(dia(L.cierre));
      var puedeCargar = !L.lista_cerrada && !lleno;
      var ingresaron = inv.filter(function (i) { return i.estado === "ingreso"; }).length;
      var T = R ? R.total : { entradas: L.cupo, disponibles: Math.max(0, L.cupo - L.usados), cargados: inv.length, enviadas: enviadas, sin_enviar: pend, ingresaron: ingresaron };
      var orgs = R ? R.organizadores : [{ soy: true, nombre: L.yo.nombre, cargados: inv.length, enviadas: enviadas, sin_enviar: pend, ingresaron: ingresaron, invitados: null }];
      if (!orgs.some(function (o) { return o.soy; })) orgs.unshift({ soy: true, nombre: L.yo.nombre, cargados: inv.length, enviadas: enviadas, sin_enviar: pend, ingresaron: ingresaron, invitados: null });
      var solo = orgs.length === 1, cadaUno = !!R && R.modo === "cada_uno";
      var lbl = function (largo, corto) { return '<span class="lg">' + largo + '</span><span class="ct">' + corto + "</span>"; };
      var nums = function (o) { return '<div class="n">' + o.cargados + '</div><div class="n v">' + o.enviadas + '</div><div class="n a">' + o.sin_enviar + '</div><div class="n i">' + o.ingresaron + "</div>"; };
      var ICO_SUBIR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7 10l5-5 5 5M5 20h14"/></svg>';
      var propio = '<div class="org-cuerpo" data-cuerpo="yo"><div class="ml-barra"><input class="buscar" id="ml-q" type="search" placeholder="Buscar" aria-label="Buscar por nombre, DNI o mail"><div class="fila" style="gap:6px">' +
          '<button class="icono" id="ml-bajar" title="Descargar lista" aria-label="Descargar lista"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button>' +
          (puedeCargar ? '<button class="icono" id="imp-abrir" title="Importar Excel o CSV" aria-label="Importar Excel o CSV">' + ICO_SUBIR + '</button><button class="btn sec chico" id="ag-abrir">+ Agregar invitado</button>' : "") + "</div></div>" +
        (puedeCargar ? '<div class="col oculto imp-caja" id="imp"><div class="fila ent"><b>Importar Excel o CSV</b><button class="icono" id="imp-x" aria-label="Cerrar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
          '<table class="modelo"><thead><tr><th>Nombre</th><th>Apellido</th>' + (porWa ? "<th>Celular</th>" : "") + "<th>Mail</th><th>DNI</th></tr></thead>" +
          "<tbody><tr><td>Ana</td><td>Pérez</td>" + (porWa ? "<td>11 5555-1234</td>" : "") + "<td>ana@mail.com</td><td>30111222</td></tr></tbody></table>" +
          '<div class="fila" style="gap:10px;flex-wrap:wrap"><label class="btn sec chico" style="flex-direction:row">Elegir archivo<input type="file" id="imp-f" accept=".csv,.xlsx,.xls,text/csv" class="oculto"></label>' +
          '<a class="chico" id="imp-modelo" download="invitados.csv" href="data:text/csv;charset=utf-8,' + (porWa ? "%EF%BB%BFNombre%3BApellido%3BCelular%3BMail%3BDNI%0AAna%3BP%C3%A9rez%3B11%205555-1234%3Bana%40mail.com%3B30111222%0A" : "%EF%BB%BFNombre%3BApellido%3BMail%3BDNI%0AAna%3BP%C3%A9rez%3Bana%40mail.com%3B30111222%0A") + '">Descargar modelo</a></div>' +
          '<div id="imp-res"></div></div>' : "") +
        '<div class="filtros" id="ml-f" role="radiogroup" aria-label="Estado">' + [["", "Todos", inv.length], ["cargado", sinEnv, pend], ["enviada", "Enviadas", inv.filter(function (i) { return i.estado === "enviada"; }).length], ["ingreso", "Ingresaron", ingresaron]]
          .map(function (o) { return '<button type="button" role="radio" data-f="' + o[0] + '" aria-checked="' + (o[0] === "") + '">' + o[1] + "</button>"; }).join("") + "</div>" +   // v0.9.2: sin cantidades (ya están en el total)
        '<div id="ml"></div>' +
        (pend && !L.envio_cerrado && L.evento.activo !== false ? (porWa ? '<button class="btn lleno wa" id="env-wa">' + ICO_WA.replace("#1FA855", "#fff") + " Enviar por WhatsApp (" + pend + ")</button>"
          : '<button class="btn lleno" id="env">Enviar ' + (pend === 1 ? "1 entrada" : pend + " entradas") + "</button>") : "") + "</div>";
      var bloques = solo ? propio : orgs.map(function (o, k) {
        var abre = o.soy || (R && R.ver_listas && o.invitados);
        var sub = cadaUno && o.cupo != null ? "<span>" + o.cupo + " entradas · " + Math.max(0, o.cupo - o.cargados) + " disponibles</span>" : "";
        return '<div class="rg org' + (o.soy ? " abierto" : "") + (abre ? "" : " fija") + '" data-org="' + (o.soy ? "yo" : k) + '"' + (abre ? ' role="button" tabindex="0" aria-expanded="' + !!o.soy + '"' : "") + '>' +
          '<div class="nm">' + (abre ? '<span class="car" aria-hidden="true"></span>' : '<span class="car"></span>') + '<b>' + h(o.soy ? "Vos" : o.nombre) + "</b>" + sub + "</div>" + nums(o) + "</div>" +
          (o.soy ? propio : abre ? '<div class="org-cuerpo oculto" data-cuerpo="' + k + '"></div>' : "");
      }).join("");
      ponerL(top + '<main class="cont lista-ancha">' +
        '<section class="tarj resu" id="resu"><div class="rg enc"><div></div><div class="n">' + lbl("Invitados", "Invit.") + '</div><div class="n">' + lbl("Enviadas", "Env.") + '</div><div class="n">' + lbl(sinEnv, "Por env.") + '</div><div class="n">' + lbl("Ingresaron", "Ingr.") + "</div></div>" +
        '<div class="rg tot"><div class="nm"><b>' + lbl("Total del evento", "Total") + "</b><span>" + T.entradas + " entradas · " + T.disponibles + " disponibles</span></div>" + nums(T) + "</div>" + bloques + "</section>" +
        '<div class="barra-wa oculto" id="wa-barra"><div><b>Enviando por WhatsApp</b><span id="wa-prox"></span></div><div class="fila" style="gap:6px"><button class="btn txt" id="wa-fin" style="color:#D8CCE2">Terminar</button><button class="btn wa" id="wa-sig">Siguiente</button></div></div>' +
        '<p class="chico" style="text-align:center">' + cierreTxt + "</p></main>");
      // ---- lista: buscar y ordenar ----
      inv.forEach(function (x, k) { x._k = k; });
      var nom = function (x) { return x.apellido ? x.apellido + ", " + (x.pila || "") : x.nombre; };
      var pila = function (x) { return x.pila || String(x.nombre).split(" ")[0]; };
      var orden = { k: "nombre", dir: 1 }, filtro = "";
      var claves = {
        nombre: function (x) { return (x.apellido || x.nombre || "").toLocaleLowerCase("es") + " " + (x.pila || "").toLocaleLowerCase("es"); },
        dni: function (x) { return x.dni ? ("000000000000" + x.dni).slice(-12) : "~"; },
        cel: function (x) { return x.celular || "~"; },
        mail: function (x) { return String(x.email || "").toLowerCase(); },
        estado: function (x) { return (ESTADO[x.estado] || [0, 0, 9])[2]; },
        carga: function (x) { return x._k; }
      };
      function acciones(i) {
        var acc = "";
        if (i.propia && i.estado !== "cargado") acc += '<button class="btn sec chico" data-ver>Ver</button>';
        else if (i.estado !== "cargado") acc += '<button class="icono" data-wa title="Mandar por WhatsApp" aria-label="Mandar por WhatsApp"><svg width="20" height="20" viewBox="0 0 24 24" fill="#1FA855"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.7-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3z"/></svg></button>';
        if (porWa && i.estado === "cargado" && !i.propia && !L.envio_cerrado && L.evento.activo !== false) acc += '<button class="btn-wa" data-wa-enviar title="Enviar por WhatsApp" aria-label="Enviar por WhatsApp">' + ICO_WA.replace("#1FA855", "#fff") + "</button>";
        else if (i.estado === "cargado" && !i.propia && !L.envio_cerrado && L.evento.activo !== false) acc += '<button class="icono" data-enviar title="Enviar entrada" aria-label="Enviar entrada"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7z"/></svg></button>';
        if (i.estado === "enviada" && !i.propia && (!porWa || i.email)) acc += '<button class="icono" data-mail title="Reenviar mail" aria-label="Reenviar mail"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></button>';
        if (!i.propia && !L.lista_cerrada) acc += '<button class="icono" data-editar title="Editar" aria-label="Editar"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg></button>';
        if (!i.propia && i.estado !== "ingreso" && !L.lista_cerrada) acc += '<button class="icono" data-quitar title="Quitar" aria-label="Quitar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
        return acc;
      }
      var colg = '<colgroup><col>' + (porWa ? '<col class="k-cel">' : "") + (conDni ? '<col class="k-dni">' : "") + '<col class="k-mail"><col class="k-est"><col class="k-ac"></colgroup>';
      function tablaOtro(o) {   // lista de otro organizador: mismas columnas que la propia, sin datos de contacto ni acciones
        var lista = (o.invitados || []).map(function (i) { return Object.assign({ nombre: i.pila }, i); }).sort(function (a, b) { return claves.nombre(a).localeCompare(claves.nombre(b), "es", { sensitivity: "base" }); });
        if (!lista.length) return '<div class="vacio">Sin invitados</div>';
        var est = function (i) { var e = ESTADO[i.estado]; return i.propia ? '<span class="st">Su entrada</span>' : e ? '<span class="st ' + e[1] + '">' + e[0] + "</span>" : ""; };
        return '<table class="tabla fija">' + colg + "<thead><tr><th>Nombre</th>" + (porWa ? '<th data-c="cel">Celular</th>' : "") + (conDni ? '<th data-c="dni">DNI</th>' : "") + '<th data-c="mail">Mail</th><th>Estado</th><th></th></tr></thead><tbody>' +
          lista.map(function (i) { return '<tr class="item"><td><b>' + h(nom(i)) + "</b></td>" + (porWa ? '<td class="c-dni"></td>' : "") + (conDni ? '<td class="c-dni"></td>' : "") + '<td class="ml-mail"></td><td>' + est(i) + '</td><td class="ac"></td></tr>'; }).join("") + "</tbody></table>";
      }
      $("#resu").addEventListener("click", function (e) {   // abrir y cerrar cada organizador
        var f = e.target.closest(".rg.org:not(.fija)"); if (!f) return;
        var k = f.getAttribute("data-org"), cu = $('[data-cuerpo="' + k + '"]', this), abre = !f.classList.contains("abierto");
        f.classList.toggle("abierto", abre); f.setAttribute("aria-expanded", abre); cu.classList.toggle("oculto", !abre);
        if (abre && k !== "yo" && !cu.innerHTML) cu.innerHTML = tablaOtro(orgs[+k]);
      });
      $("#resu").addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".rg.org:not(.fija)")) { e.preventDefault(); e.target.click(); } });
      function pintarLista() {
        var q = ($("#ml-q").value || "").trim().toLocaleLowerCase("es"), qd = q.replace(/\D/g, "");
        var f = claves[orden.k];
        var vis = inv.filter(function (x) {
          if (filtro && x.estado !== filtro) return false;
          if (!q) return true;
          return (nom(x) + " " + x.nombre + " " + (x.email || "")).toLocaleLowerCase("es").indexOf(q) >= 0 || (qd && String(x.dni || "").indexOf(qd) >= 0);
        }).sort(function (a, b) { var x = f(a), y = f(b), c = typeof x === "string" ? x.localeCompare(y, "es", { sensitivity: "base" }) : x - y; return (c || a._k - b._k) * orden.dir; });
        var th = function (k, t) { return '<th data-ord="' + k + '" class="' + (orden.k === k ? "act" : "") + '">' + t + (orden.k === k ? '<span class="fl">' + (orden.dir > 0 ? "▲" : "▼") + "</span>" : "") + "</th>"; };
        var est = function (i) { var e = ESTADO[i.estado]; return i.propia ? '<span class="st">Tu entrada</span>' : e ? '<span class="st ' + e[1] + '">' + (porWa && i.estado !== "cargado" ? ICO_WA : "") + e[0] + "</span>" : ""; };
        var attrs = function (i) { return ' class="item" data-id="' + i.id + '" data-nom="' + h(i.nombre) + '" data-pila="' + h(pila(i)) + '"'; };
        $("#ml").innerHTML = !vis.length ? '<div class="vacio">' + (q || filtro ? "Sin resultados" : "Sin invitados") + "</div>" :
          '<table class="tabla fija">' + colg + '<thead><tr>' + th("nombre", "Nombre") + (porWa ? th("cel", "Celular").replace("<th ", '<th data-c="cel" ') : "") + (conDni ? th("dni", "DNI").replace("<th ", '<th data-c="dni" ') : "") + th("mail", "Mail").replace("<th ", '<th data-c="mail" ') + th("estado", "Estado") + "<th></th></tr></thead><tbody>" +
          vis.map(function (i) { return "<tr" + attrs(i) + "><td><b>" + h(nom(i)) + '</b><span class="sub-cel">' + h(porWa && i.celular ? celLindo(i.celular) : i.dni ? "DNI " + i.dni : i.email || "") + "</span></td>" + (porWa ? '<td class="c-dni">' + h(celLindo(i.celular)) + "</td>" : "") + (conDni ? '<td class="c-dni">' + h(i.dni || "") + "</td>" : "") + '<td class="ml-mail">' + h(i.propia ? "" : i.email || "") + "</td><td>" + est(i) + '</td><td class="ac">' + acciones(i) + "</td></tr>"; }).join("") + "</tbody></table>";
      }
      $("#ml-q").addEventListener("input", pintarLista);
      $("#ml-bajar").onclick = function () {   // CSV para Excel (punto y coma, con BOM)
        var c = function (v) { v = String(v == null ? "" : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        var filas = [["Nombre", "Apellido", "Celular", "Mail", "DNI", "Estado"]].concat(inv.slice().sort(function (a, b) { return claves.nombre(a).localeCompare(claves.nombre(b), "es", { sensitivity: "base" }); }).map(function (i) {
          return [i.apellido ? i.pila || "" : i.nombre, i.apellido || "", i.celular || "", i.propia ? "" : i.email || "", i.dni || "", i.propia ? "Tu entrada" : (ESTADO[i.estado] || [""])[0]]; }));
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + filas.map(function (f) { return f.map(c).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" }));
        a.download = "invitados - " + String(E.titulo || "evento").replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim() + ".csv"; document.body.appendChild(a); a.click(); a.remove();
      };
      $("#ml-f").addEventListener("click", function (e) { var b = e.target.closest("[data-f]"); if (!b) return; filtro = b.getAttribute("data-f"); $$("[data-f]", this).forEach(function (x) { x.setAttribute("aria-checked", x === b); }); pintarLista(); });
      $("#ml").addEventListener("click", function (e) { var t = e.target.closest("th[data-ord]"); if (!t) return; var k = t.getAttribute("data-ord"); orden = { k: k, dir: orden.k === k ? -orden.dir : 1 }; pintarLista(); });
      pintarLista();
      // ---- agregar y editar: el mismo cuadro ----
      var CAMPO = { dni: "DNI", email: "Mail", celular: "Celular" };
      function repetido(d, excluir) {   // qué dato está repetido y, si se puede saber, con quién
        return rpc("tk_a_repetido", { p_espectaculo: ev, p_datos: d, p_excluir: excluir || null }).then(function (r) {
          if (!r.ok || !r.campo) return ERR.ya_invitado;
          var c = CAMPO[r.campo];
          if (r.mia) return c + " ya cargado: " + r.invitado;
          if (r.organizador) return c + " ya cargado por " + r.organizador + ": " + r.invitado;
          return (r.campo === "dni" ? "Ese DNI" : r.campo === "email" ? "Ese mail" : "Ese celular") + " ya lo cargó otro organizador";
        }, function () { return ERR.ya_invitado; });
      }
      function abrirForm(x) {   // x: invitado a editar; sin x, agregar
        var ed = !!x, agregados = [];
        var fijo = function (t, v) { return '<div class="fijo"><span class="et">' + t + "</span><span>" + h(v || "") + "</span></div>"; };
        var val = function (v) { return v ? ' value="' + h(v) + '"' : ""; };
        var campos = '<label>Nombre<input data-dato="nombre" maxlength="60" autocomplete="off"' + val(ed && (x.apellido ? x.pila : x.nombre)) + '></label><label>Apellido<input data-dato="apellido" maxlength="60" autocomplete="off"' + val(ed && x.apellido) + "></label>";
        var dniC = (cp.dni || "no") !== "no" || (ed && x.dni) ? '<label>DNI' + (cp.dni === "opcional" ? ' <span class="op">(opcional)</span>' : "") + '<input data-dato="dni" inputmode="numeric" maxlength="12"' + val(ed && x.dni) + "></label>" : "";
        var mailC = function (opc) { return '<label>Mail' + (opc ? ' <span class="op">(opcional)</span>' : "") + '<input data-dato="email" type="email" inputmode="email" autocomplete="off"' + val(ed && x.email) + "></label>"; };
        var celC = function (opc) { return (cp.celular || "no") === "no" && !porWa ? "" : '<label>Celular' + (opc ? ' <span class="op">(opcional)</span>' : "") + '<input data-dato="celular" inputmode="tel" placeholder="11 5555-1234"' + val(ed && x.celular ? celLindo(x.celular) : "") + "></label>"; };
        if (ed) campos += porWa ? fijo("Celular", celLindo(x.celular)) + dniC + mailC(true) : fijo("Mail", x.email) + dniC + celC(cp.celular === "opcional");
        else campos += porWa ? campo("celular", "Celular", 'inputmode="tel" ', 'placeholder="11 5555-1234"') + dniC + mailC(true)
          : mailC(false) + dniC + campo("celular", "Celular", 'inputmode="tel" ', 'placeholder="11 5555-1234"') + resp;
        var agBtn = ed ? "" : agenda ? '<button class="agenda" id="ag-agenda" type="button">+ Elegir de mis contactos</button>'
          : esIos ? '<div class="agenda off">+ Elegir de mis contactos <span class="info tip-largo" tabindex="0" id="ag-ios" aria-label="Cómo activarlo en iPhone" data-tip="iPhone: Ajustes › Apps › Safari › Avanzado › Cambios de función › Contact Picker API (activar) · cerrar Safari y volver a abrir">i</span></div>' : "";
        var caja = document.createElement("div"); caja.className = "capa";
        caja.innerHTML = '<div class="velo"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="ag-t" id="ag"><div class="fila ent"><h2 id="ag-t">' + (ed ? "Editar invitado" : "Agregar invitado") + '</h2><button class="icono" id="ag-x" aria-label="Cerrar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
          agBtn + '<div class="col" style="gap:10px">' + campos + '</div><p class="error" id="ag-err"></p>' +
          '<div class="m-ac"><button class="btn sec" id="ag-fin">' + (ed ? "Cancelar" : "Listo") + '</button><button class="btn lleno" id="ag-ok">' + (ed ? "Guardar" : "Agregar") + "</button></div>" +
          (ed ? "" : '<p class="chico" id="ag-hechos"></p>') + "</div>";
        document.body.appendChild(caja); document.body.classList.add("con-capa");
        var primero = $('[data-dato="nombre"]', caja); setTimeout(function () { primero.focus(); }, 30);
        var cerrar = function () { caja.remove(); document.body.classList.remove("con-capa"); document.removeEventListener("keydown", esc); if (agregados.length) vMiLista(ev, cont); };
        var esc = function (e) { if (e.key === "Escape") cerrar(); };
        document.addEventListener("keydown", esc);
        $("#ag-x", caja).onclick = cerrar; $("#ag-fin", caja).onclick = cerrar; $(".velo", caja).onclick = cerrar;
        if ($("#ag-agenda", caja)) $("#ag-agenda", caja).onclick = elegirContacto;
        $("#ag-ok", caja).onclick = function () {
          var d = {}; $$("[data-dato]", caja).forEach(function (i) { d[i.getAttribute("data-dato")] = i.value.trim(); });
          if (d.celular) { var nc = normCel(d.celular); if (!nc) return ($("#ag-err", caja).textContent = "Revisá el celular (ej.: 11 5555-1234)"); d.celular = nc; }
          var b = this; b.disabled = true; $("#ag-err", caja).textContent = "";
          var llamada = ed ? rpc("tk_a_invitado_editar", { p_espectaculo: ev, p_compra: x.id, p_datos: d }) : rpc("tk_a_invitado_agregar", { p_espectaculo: ev, p_datos: d });
          llamada.then(function (r) {
            if (r.ok) {
              if (ed) { cerrar(); toast("Guardado"); return vMiLista(ev, cont); }
              agregados.push((d.apellido ? d.apellido + ", " : "") + d.nombre); L.usados++;
              $("#ag-hechos", caja).textContent = "Agregados: " + agregados.join(" · ");
              $$("[data-dato]", caja).forEach(function (i) { i.value = ""; }); primero.focus();
              if (L.usados >= L.cupo) { b.textContent = "Sin lugares"; return; }
              b.disabled = false; return;
            }
            b.disabled = false;
            if (r.error === "ya_invitado") return repetido(d, ed ? x.id : null).then(function (t) { $("#ag-err", caja).textContent = t; });
            $("#ag-err", caja).textContent = msg(r);
          });
        };
        caja.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); $("#ag-ok", caja).click(); } });
      }
      if ($("#ag-abrir")) $("#ag-abrir").onclick = function () { abrirForm(null); };
      $("#ml").addEventListener("click", function (e) {
        var b = e.target.closest("[data-editar]"); if (!b) return;
        var id = b.closest(".item").getAttribute("data-id"); abrirForm(inv.filter(function (i) { return i.id === id; })[0]);
      });
      // ---- importar Excel o CSV: Nombre, Apellido, Mail, DNI ----
      if ($("#imp-abrir")) $("#imp-abrir").onclick = function () { $("#imp").classList.toggle("oculto"); };
      if ($("#imp-x")) $("#imp-x").onclick = function () { $("#imp").classList.add("oculto"); };
      if ($("#imp-f")) $("#imp-f").onchange = function () {
        var f = this.files[0]; if (!f) return; this.value = "";
        leerPlanilla(f).then(function (filas) {
          var r = mapearInvitados(filas), box = $("#imp-res"), disp = Math.max(0, L.cupo - L.usados);
          if (r.error) return (box.innerHTML = '<p class="error">' + h(r.error) + "</p>");
          if (!r.filas.length) return (box.innerHTML = '<p class="error">Sin filas</p>');
          box.innerHTML = '<div class="res-f"><span>Filas</span><b>' + r.filas.length + (r.filas.length > disp ? ' <span class="falta">' + disp + " disponibles</span>" : "") + "</b></div>" +
            '<button class="btn lleno" id="imp-ok">Cargar ' + (r.filas.length === 1 ? "1 invitado" : r.filas.length + " invitados") + "</button>";
          $("#imp-ok").onclick = function () {
            var b = this, ok = 0, errs = [], k = 0; b.disabled = true;
            (function sig() {
              if (k >= r.filas.length) {
                box.innerHTML = '<div class="res-f"><span>Cargados</span><b>' + ok + "</b></div>" + (errs.length ? '<div class="res-f"><span>Con error</span><b>' + errs.length + "</b></div>" +
                  '<ul class="imp-err">' + errs.map(function (e) { return "<li>Fila " + e[0] + ": " + h(e[1]) + "</li>"; }).join("") + "</ul>" : "") +
                  '<button class="btn sec" id="imp-fin">Ver lista</button>';
                $("#imp-fin").onclick = function () { vMiLista(ev, cont); };
                return;
              }
              var x = r.filas[k++]; b.textContent = "Cargando " + k + " de " + r.filas.length + "…";
              if (x.datos.celular) { var nc = normCel(x.datos.celular); if (!nc) { errs.push([x.fila, "Revisá el celular"]); return sig(); } x.datos.celular = nc; }
              rpc("tk_a_invitado_agregar", { p_espectaculo: ev, p_datos: x.datos }).then(function (res) { if (res.ok) ok++; else errs.push([x.fila, msg(res)]); sig(); });
            })();
          };
        }).catch(function () { $("#imp-res").innerHTML = '<p class="error">No se pudo leer el archivo</p>'; });
      };
      // ---- WhatsApp: elegir de la agenda, enviar de a uno y varios seguidos ----
      function elegirContacto() {
        var pedir = function (props) { return navigator.contacts.select(props, { multiple: false }); };
        (navigator.contacts.getProperties ? navigator.contacts.getProperties() : Promise.resolve(["name", "tel", "email"]))
          .then(function (ok) { return pedir(["name", "tel", "email"].filter(function (x) { return ok.indexOf(x) >= 0; })); })
          .then(function (cs) {
            var k = cs && cs[0]; if (!k) return;
            var txt0 = function (v) { v = (v || [])[0]; return v == null ? "" : String(typeof v === "object" ? v.number || v.value || "" : v).trim(); };
            var n = txt0(k.name).split(/\s+/), set = function (d, v) { var x = $('[data-dato="' + d + '"]', $("#ag")); if (x && v) x.value = v; };
            set("nombre", n.length > 1 ? n.slice(0, -1).join(" ") : n[0]); set("apellido", n.length > 1 ? n[n.length - 1] : "");
            var tel = (k.tel || []).map(function (t) { return txt0([t]); }), cel = tel.filter(function (t) { return normCel(t); })[0] || tel[0] || "";
            set("celular", cel); set("email", txt0(k.email));
            if (porWa && !cel) toast("El contacto no tiene celular");
          }).catch(function () {});
      };
      function enviarWa(id, w) {   // w: ventana abierta en el toque (si no, el navegador la bloquea)
        return rpc("tk_a_invitado_enviar", { p_espectaculo: ev, p_ids: [id] }).then(function (r) {
          if (!r.ok) { if (w) w.close(); toast(msg(r)); return false; }
          return rpc("tk_a_link_invitado", { p_espectaculo: ev, p_compra: id }).then(function (k) {
            if (!k.ok) { if (w) w.close(); toast(msg(k)); return false; }
            var u = waUrl(k.celular, "Hola " + (k.pila || String(k.nombre).split(" ")[0]) + ", acá está tu invitación para " + pub(E) + ". Mostrá el QR al llegar: " + APP + "/e/" + k.link);
            if (w) w.location.href = u; else location.href = u;
            var x = inv.filter(function (i) { return i.id === id; })[0];
            if (x) { x.estado = "enviada"; if (x.email) funcion("tk-a-mail", { evento: ev, ids: [id] }); }   // mail de respaldo
            return true;
          });
        });
      }
      var cola = [], enCola = 0;
      function proxWa() {
        var x = inv.filter(function (i) { return i.id === cola[enCola]; })[0];
        if (!x) { $("#wa-barra").classList.add("oculto"); return vMiLista(ev, cont); }
        $("#wa-prox").textContent = (enCola + 1) + " de " + cola.length + " · " + nom(x);
      }
      if ($("#env-wa")) $("#env-wa").onclick = function () {
        cola = inv.filter(function (i) { return i.estado === "cargado" && !i.propia; }).sort(function (a, b) { return claves.nombre(a).localeCompare(claves.nombre(b), "es", { sensitivity: "base" }); }).map(function (i) { return i.id; });
        enCola = 0; this.classList.add("oculto"); $("#wa-barra").classList.remove("oculto"); proxWa();
      };
      if ($("#wa-sig")) $("#wa-sig").onclick = function () {
        var id = cola[enCola]; if (!id) return; var w = window.open("", "_blank");
        enviarWa(id, w).then(function () { enCola++; pintarLista(); proxWa(); });
      };
      if ($("#wa-fin")) $("#wa-fin").onclick = function () { vMiLista(ev, cont); };
      if ($("#env")) $("#env").onclick = function () {
        var b = this; b.disabled = true; b.textContent = "Enviando…";
        rpc("tk_a_invitado_enviar", { p_espectaculo: ev, p_ids: null }).then(function (r) {
          if (!r.ok) { b.disabled = false; toast(msg(r)); return vMiLista(ev, cont); }
          funcion("tk-a-mail", { evento: ev }).then(function (m) {
            toast(m.ok ? (m.enviados ? "Listo: " + m.enviados + (m.enviados === 1 ? " mail enviado" : " mails enviados") : "Entradas listas") : "Entradas listas, pero los mails fallaron: " + msg(m));
            vMiLista(ev, cont);
          });
        });
      };
      $("#ml").onclick = function (e) {
        var it = e.target.closest(".item"); if (!it) return; var id = it.getAttribute("data-id");
        if (e.target.closest("[data-quitar]")) {
          var yaEnviada = !!it.querySelector(".st.env");
          if (!confirm("¿Quitar a " + it.getAttribute("data-nom") + "?" + (yaEnviada ? " Le llega un mail avisando que la entrada ya no es válida." : ""))) return;
          var quitar = function (aviso) { rpc("tk_a_invitado_quitar", { p_espectaculo: ev, p_compra: id }).then(function (r) { if (!r.ok) toast(msg(r)); else toast(aviso ? "Quitado · aviso enviado" : "Quitado"); vMiLista(ev, cont); }); };
          if (!yaEnviada) quitar(false);
          else funcion("tk-a-mail", { evento: ev, ids: [id], anulada: true }).then(function (m) { quitar(m.ok && m.enviados > 0); }, function () { quitar(false); });
        }
        if (e.target.closest("[data-ver]")) rpc("tk_a_link_invitado", { p_espectaculo: ev, p_compra: id }).then(function (r) { if (!r.ok) return toast(msg(r)); ir("/e/" + r.link); });
        if (e.target.closest("[data-wa-enviar]")) { var w0 = window.open("", "_blank"); enviarWa(id, w0).then(function (ok) { if (ok) vMiLista(ev, cont); }); }
        if (e.target.closest("[data-enviar]")) {
          var bt = e.target.closest("[data-enviar]"); bt.disabled = true;
          rpc("tk_a_invitado_enviar", { p_espectaculo: ev, p_ids: [id] }).then(function (r) {
            if (!r.ok) { toast(msg(r)); return vMiLista(ev, cont); }
            funcion("tk-a-mail", { evento: ev, ids: [id] }).then(function (m) { toast(m.ok && m.enviados ? "Entrada enviada" : m.ok ? "Entrada lista" : "Entrada lista, pero el mail falló: " + msg(m)); vMiLista(ev, cont); });
          });
        }
        if (e.target.closest("[data-mail]")) funcion("tk-a-mail", { evento: ev, ids: [id] }).then(function (m) { toast(m.ok && m.enviados ? "Mail reenviado" : msg(m)); });
        if (e.target.closest("[data-wa]")) {
          var w = window.open("", "_blank");
          rpc("tk_a_link_invitado", { p_espectaculo: ev, p_compra: id }).then(function (r) {
            if (!r.ok) { if (w) w.close(); return toast(msg(r)); }
            var u = waUrl(r.celular, "Hola " + (r.pila || it.getAttribute("data-pila") || String(r.nombre).split(" ")[0]) + ", acá está tu invitación para " + pub(E) + ". Mostrá el QR al llegar: " + APP + "/e/" + r.link);
            if (w) w.location.href = u; else location.href = u;
          });
        }
      };
    });
  }

  // ---------- planillas (importar invitados) ----------
  function leerPlanilla(f) {   // devuelve filas (arrays de texto); CSV propio, Excel con SheetJS (se carga solo si hace falta)
    var ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "xlsx" || ext === "xls") {
      var cargar = window.XLSX ? Promise.resolve() : new Promise(function (ok, mal) { var sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"; sc.onload = ok; sc.onerror = mal; document.head.appendChild(sc); });
      return cargar.then(function () { return f.arrayBuffer(); }).then(function (b) { var wb = XLSX.read(b, { type: "array" }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }); });
    }
    return f.text().then(parseCSV);
  }
  function parseCSV(t) {
    t = t.replace(/^\uFEFF/, "");
    var pl = t.split(/\r?\n/)[0] || "", sep = (pl.match(/;/g) || []).length > (pl.match(/,/g) || []).length ? ";" : (pl.indexOf("\t") >= 0 && pl.indexOf(",") < 0 ? "\t" : ",");
    var filas = [], fila = [], c = "", q = false;
    for (var i = 0; i < t.length; i++) {
      var ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { fila.push(c); c = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; fila.push(c); filas.push(fila); fila = []; c = ""; }
      else c += ch;
    }
    if (c || fila.length) { fila.push(c); filas.push(fila); }
    return filas;
  }
  function mapearInvitados(filas) {
    var norm = function (x) { return String(x || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
    filas = filas.filter(function (f) { return f.some(function (x) { return String(x || "").trim(); }); });
    if (!filas.length) return { filas: [] };
    var cab = filas[0].map(norm), idx = function (nombres) { for (var k = 0; k < cab.length; k++) if (nombres.indexOf(cab[k]) >= 0) return k; return -1; };
    var col = { nombre: idx(["nombre", "nombres"]), apellido: idx(["apellido", "apellidos"]), email: idx(["mail", "email", "e-mail", "correo", "correo electronico"]), dni: idx(["dni", "documento", "nro de documento"]), celular: idx(["celular", "cel", "telefono", "tel", "whatsapp", "movil"]) };
    var conCab = col.nombre >= 0 || col.email >= 0;
    if (!conCab) col = { nombre: 0, apellido: 1, email: 2, dni: 3 };
    else if (col.nombre < 0 || col.apellido < 0 || (col.email < 0 && col.celular < 0)) return { error: "Columnas: Nombre, Apellido, Celular o Mail, DNI" };
    return { filas: filas.slice(conCab ? 1 : 0).map(function (f, k) {
      var v = function (c) { return c >= 0 ? String(f[c] || "").trim() : ""; };
      var d = { nombre: v(col.nombre), apellido: v(col.apellido), email: v(col.email) }; if (col.dni >= 0 && v(col.dni)) d.dni = v(col.dni); if (col.celular >= 0 && v(col.celular)) d.celular = v(col.celular);
      return { fila: k + (conCab ? 2 : 1), datos: d };
    }) };
  }

  // ---------- invitado: mi entrada (sin cuenta, solo el link) ----------
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function deHex(s) { var a = new Uint8Array(s.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; }
  function ics(E, link) {
    var d = new Date(E.fecha), f = function (x) { return x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
    var t = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Taqui//ES", "BEGIN:VEVENT", "UID:" + link + "@taqui", "DTSTAMP:" + f(new Date()), "DTSTART:" + f(d), "DTEND:" + f(E.hasta ? new Date(E.hasta) : new Date(d.getTime() + 5 * 3600e3)),
      "SUMMARY:" + String(pub(E)).replace(/[,;\n]/g, " "), "LOCATION:" + [E.lugar && E.lugar.nombre, E.lugar && E.lugar.direccion].filter(Boolean).join(" - ").replace(/[,;\n]/g, " "),
      "DESCRIPTION:Tu invitación: " + APP + "/e/" + link, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    // iPhone / iPad: el .ics abre directo el Calendario. Resto (Android, compu): Google Calendar, que funciona también desde el navegador de WhatsApp o Gmail
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) { location.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(t); return; }
    var fin = E.hasta ? new Date(E.hasta) : new Date(d.getTime() + 5 * 3600e3);
    var g = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(pub(E)) + "&dates=" + f(d) + "/" + f(fin) +
      "&location=" + encodeURIComponent([E.lugar && E.lugar.nombre, E.lugar && E.lugar.direccion].filter(Boolean).join(", ")) + "&details=" + encodeURIComponent("Tu invitación: " + APP + "/e/" + link);
    var a = document.createElement("a"); a.href = g; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
  }
  function pub(e) { return (e && e.titulo) || ""; }   // nombre del evento: lo ven invitados y organizadores (mail, WhatsApp, entrada)
  function logoTaqui() { return '<img class="logo-tq" src="' + (CFG.logo_blanco || "") + '" alt="Taqui" width="53" height="24">'; }
  function pieTaqui() {
    return '<a class="pie tq" href="https://taqui.vertexsur.com/" target="_blank" rel="noopener"><span>Entradas por</span><img src="' + (CFG.logo || "") + '" alt="Taqui" width="70" height="32"></a>';
  }
  function vVistaPrevia(id) {   // la entrada real con un invitado de ejemplo; el QR no sirve para entrar
    cargando();
    rpc("tk_a_evento", { p_espectaculo: id }).then(function (E) {
      if (!E.ok) return poner(cab(barraUsuario(["/inicio", "Inicio"])) + '<main class="cont"><p class="aviso mal">' + h(msg(E)) + "</p></main>");
      var sec = ""; for (var i = 0; i < 32; i++) sec += "0123456789abcdef"[Math.floor(Math.random() * 16)];
      mostrarEntrada({ ok: true, ahora: Date.now(), invitado: { nombre: "Nombre Apellido" }, entrada: { id: "vista-previa", secreto: sec },
        evento: { titulo: E.titulo, productora: E.productora.oculta ? null : E.productora.nombre, fecha: E.fecha, hasta: E.hasta, lugar: E.lugar, dress_code: E.config.dress_code, imagen_url: E.imagen_url } }, null, id);
    });
  }
  function vInvitado(link) {
    cargando();
    rpc("tk_a_entrada", { p_link: link }).then(function (R) { mostrarEntrada(R, link, null); });
  }
  function mostrarEntrada(R, link, vista) {   // vista = id del evento cuando es la vista previa de la productora
    (function () {
      if (!R.ok) {
        var m = { anulada: ["#E2262F", "#FCE9EA", "✕", "Esta entrada fue anulada", "Si creés que es un error, hablá con quien te invitó."] }[R.error] ||
          (R.error === "red" ? ["#6B5A77", "#EEE8F2", "!", "No hay conexión", "Revisá tu conexión y volvé a abrir el link."] : ["#6B5A77", "#EEE8F2", "?", "No encontramos esta entrada", "Revisá el último mail que te llegó."]);
        return poner('<main class="cont ang"><div class="estado" style="background:' + m[1] + '"><div class="ic" style="background:' + m[0] + '">' + m[2] + '</div><div class="col" style="gap:4px"><b>' + m[3] + '</b><span class="chico">' + m[4] + '</span></div></div></main>' + pieTaqui());
      }
      var E = R.evento, en = R.entrada, off = R.ahora - Date.now();
      var dir = [E.lugar && E.lugar.nombre, E.lugar && E.lugar.direccion].filter(Boolean).join(", ");
      // opción A (14/12): flyer con reborde blanco sobre su imagen difuminada, alineado con la columna; en el celular, arriba y centrado
      var top = cabEv(E.imagen_url, '<div class="fila ev-fila ent-fila">' + (E.imagen_url ? '<img class="flyer ent" src="' + h(E.imagen_url) + '" alt="">' : "") +
        '<div class="col" style="gap:4px">' + (E.productora ? '<span class="chico" style="text-transform:uppercase;letter-spacing:.04em;color:#D8CCE2">' + h(E.productora) + "</span>" : "") +
        "<h1>" + h(pub(E)) + '</h1><span class="sub">' + h(fechaR(E.fecha, E.hasta)) + "</span></div></div>");
      var principal;
      if (en.ingreso_at) principal = '<div class="estado" style="background:#E6F4EC"><div class="ic" style="background:#1F8A4C">✓</div><div class="col" style="gap:4px"><b>Ya ingresaste</b><span class="chico">' + h(fecha(en.ingreso_at)) + ". ¡Que lo disfrutes!</span></div></div>";
      else if (R.terminado) principal = '<div class="estado" style="background:#EEE8F2"><div class="ic" style="background:#6B5A77">i</div><div class="col" style="gap:4px"><b>El evento ya terminó</b><span class="chico">Gracias por venir.</span></div></div>';
      else principal = '<div class="qr"><div class="cod" id="qr" aria-label="Código QR de tu invitación"></div><b style="font-family:Fredoka,Nunito,sans-serif;font-size:20px">' + h(R.invitado.nombre) + '</b>' +
        '<div class="bar"><div id="qr-b" style="width:100%"></div></div><span class="chico" id="qr-t"></span></div>' +
        '<p class="chico" style="text-align:center">En la puerta mostrá el QR</p>';
      var barraVista = vista ? '<div class="vista-barra"><a href="/ev/' + vista + '/publicar" data-ir>‹ Volver</a><b>Vista previa de la entrada</b></div>' : "";
      poner(barraVista + top + '<main class="cont ang"><span style="font-size:16px">Hola <b>' + h(String(R.invitado.nombre).split(" ")[0]) + "</b>, esta es tu invitación.</span>" + principal +
        '<div class="col" style="gap:8px;font-size:14px">' + (dir ? '<div class="fila"><span class="chico" style="width:84px">Dónde</span><b>' + h(dir) + "</b></div>" : "") +
        (E.dress_code ? '<div class="fila"><span class="chico" style="width:84px">Dress code</span><b>' + h(E.dress_code) + "</b></div>" : "") + "</div>" +
        '<div class="fila">' + (dir ? '<a class="btn sec" style="flex:1" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dir) + '">Cómo llegar</a>' : "") +
        '<button class="btn sec" style="flex:1" id="cal">Agendar</button></div></main>' + pieTaqui());
      $("#cal").onclick = function () { ics(E, link || "vista-previa"); };
      if (!$("#qr")) return;
      var clave = null, ultima = -1, seg = (R.qr && R.qr.segundos) || 20, pref = (R.qr && R.qr.prefijo) || "TQ";
      var sub = window.crypto && crypto.subtle;
      if (!sub) { $("#qr-t").textContent = "Abrí este link en Chrome o Safari para ver tu QR."; return; }
      sub.importKey("raw", deHex(en.secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]).then(function (k) { clave = k; tic(); });
      function tic() {
        var ms = Date.now() + off, w = Math.floor(ms / 1000 / seg), resto = seg - (ms / 1000) % seg;
        $("#qr-b").style.width = Math.round(resto * 100 / seg) + "%";
        $("#qr-t").textContent = "El código cambia en " + Math.ceil(resto) + " s";
        if (w === ultima || !clave) return; ultima = w;
        sub.sign("HMAC", clave, new TextEncoder().encode(en.id + "." + w)).then(function (s) {
          var q = qrcode(0, "M"); q.addData(pref + "." + en.id + "." + w + "." + hex(s).slice(0, 16)); q.make();
          var el = $("#qr"); if (el) { el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); el.setAttribute("data-qr", pref + "." + en.id + "." + w + "." + hex(s).slice(0, 16)); }
        });
      }
      var t1 = setInterval(tic, 250);
      var t2 = setInterval(function () {               // se entera solo cuando la puerta lo marca
        if (document.hidden || vista) return;
        rpc("tk_a_entrada", { p_link: link }).then(function (r) { if ((r.ok && r.entrada.ingreso_at) || r.error === "anulada") vInvitado(link); });
      }, 15000);
      limpiar.push(function () { clearInterval(t1); clearInterval(t2); });
    })();
  }

  // ---------- puerta ----------
  function vPuerta() {
    document.body.className = "puerta";
    var P = null; try { P = JSON.parse(sessionStorage.getItem("tka_puerta") || "null"); } catch (e) {}
    if (!P) return puertaLogin();
    if (!P.fun) return puertaFunciones(P);
    puertaEscaner(P);
  }
  function puertaLogin() {
    var slug = new URLSearchParams(location.search).get("p") || "";
    poner('<main class="cont ang"><span class="marca">' + logoTaqui() + ' · Puerta</span><h1>Control de ingreso</h1>' +
      '<label style="color:#ccc">Productora<input id="pu-s" autocapitalize="off" value="' + h(slug) + '" placeholder="dirección de la productora"></label>' +
      '<label style="color:#ccc">PIN de puerta<input id="pu-p" type="password" inputmode="numeric" maxlength="8"></label>' +
      '<button class="btn lleno" id="pu-ok">Entrar</button><p class="error" id="pu-err"></p></main>');
    $("#pu-ok").onclick = function () {
      var s = $("#pu-s").value.trim().toLowerCase(), pin = $("#pu-p").value.trim();
      rpc("tk_puerta_login", { p_slug: s, p_pin: pin }).then(function (r) {
        if (r.error || !r.ok) return ($("#pu-err").textContent = r.error === "productora" ? "No encontramos esa productora." : r.error === "pin" ? "PIN incorrecto." : r.error === "bloqueado" ? "Demasiados intentos. Esperá unos minutos." : msg(r));
        var P = { prod: r.productora_id, pin: pin, funciones: r.funciones };
        sessionStorage.setItem("tka_puerta", JSON.stringify(P)); vPuerta();
      });
    };
  }
  function puertaFunciones(P) {
    poner('<main class="cont ang"><div class="fila ent"><span class="marca">' + logoTaqui() + ' · Puerta</span><button class="btn txt" style="color:#ccc" id="pu-x">Salir</button></div><h1>¿Qué evento controlás?</h1>' +
      (P.funciones.length ? P.funciones.map(function (f) { return '<button class="btn osc lleno" style="height:auto;padding:14px;flex-direction:column;align-items:flex-start;background:#222" data-fun="' + f.id + '"><b>' + h(f.titulo) + '</b><span class="chico" style="color:#bbb">' + h(fecha(f.fecha_hora)) + " · " + f.ingresadas + " de " + f.vendidas + " ingresaron</span></button>"; }).join("") : '<p class="aviso">No hay eventos para hoy.</p>') + "</main>");
    $("#pu-x").onclick = function () { sessionStorage.removeItem("tka_puerta"); vPuerta(); };
    $$("[data-fun]").forEach(function (b) { b.onclick = function () { P.fun = b.getAttribute("data-fun"); P.titulo = b.querySelector("b").textContent; sessionStorage.setItem("tka_puerta", JSON.stringify(P)); vPuerta(); }; });
  }
  function puertaEscaner(P) {
    poner('<main class="cont ang"><div class="fila ent"><span class="marca">' + h(P.titulo || "Puerta") + '</span><button class="btn txt" style="color:#ccc" id="pu-cam">Cambiar evento</button></div>' +
      '<video id="pu-v" playsinline muted></video><p class="chico" style="color:#bbb;text-align:center" id="pu-msg">Apuntá al QR de la entrada.</p>' +
      '<div class="fila"><input id="pu-cod" placeholder="o escribí el código" autocapitalize="characters"><button class="btn osc" id="pu-man" style="background:#333">Validar</button></div></main>' +
      '<div class="res oculto" id="pu-r"></div>');
    $("#pu-cam").onclick = function () { delete P.fun; sessionStorage.setItem("tka_puerta", JSON.stringify(P)); vPuerta(); };
    var ocupado = false, ultimo = "", cuando = 0;
    function validar(txt) {
      txt = String(txt || "").trim(); if (!txt || ocupado) return;
      if (txt === ultimo && Date.now() - cuando < 4000) return;
      ocupado = true; ultimo = txt; cuando = Date.now();
      var fn = txt.indexOf("TQ.") === 0 ? "tk_a_puerta_qr" : "tk_marcar_ingreso";
      var args = fn === "tk_a_puerta_qr" ? { p_productora: P.prod, p_pin: P.pin, p_funcion: P.fun, p_qr: txt, p_quien: "Puerta" } : { p_productora: P.prod, p_pin: P.pin, p_funcion: P.fun, p_token_o_codigo: txt.toUpperCase(), p_quien: "Puerta" };
      rpc(fn, args).then(function (r) {
        var k = r.resultado, c, t, s = h(r.nombre || "");
        if (k === "ok" || k === "ok_revision") { c = "ok"; t = "PASA"; }
        else if (k === "ya_ingreso") { c = "ya"; t = "YA INGRESÓ"; s += r.ingreso_at ? "<br>a las " + h(fecha(r.ingreso_at).split("· ")[1]) : ""; }
        else if (k === "qr_vencido") { c = "mal"; t = "QR VENCIDO"; s = "Parece una captura. Pedile que abra su entrada desde el link del mail."; }
        else if (k === "otra_funcion") { c = "mal"; t = "OTRO EVENTO"; }
        else if (k === "rechazada") { c = "mal"; t = "ANULADA"; }
        else if (r.error) { c = "mal"; t = "ERROR"; s = r.error === "red" ? "Sin conexión" : h(r.error); }
        else { c = "mal"; t = "NO VÁLIDA"; }
        var el = $("#pu-r"); el.className = "res " + c; el.innerHTML = "<b>" + t + "</b><span>" + s + '</span><span class="chico" style="color:#fff;opacity:.8">Tocá para seguir</span>';
        if (navigator.vibrate) navigator.vibrate(c === "ok" ? 80 : [80, 60, 80]);
        el.onclick = function () { el.className = "res oculto"; ocupado = false; };
        setTimeout(function () { if (!el.classList.contains("oculto")) el.click(); }, c === "ok" ? 1800 : 4000);
      });
    }
    $("#pu-man").onclick = function () { validar($("#pu-cod").value); $("#pu-cod").value = ""; };
    window.tkaValidar = validar;   // pruebas
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $("#pu-msg").textContent = "Este navegador no deja usar la cámara. Escribí el código."; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then(function (st) {
      var v = $("#pu-v"); if (!v) return st.getTracks().forEach(function (t) { t.stop(); });
      v.srcObject = st; v.play(); limpiar.push(function () { st.getTracks().forEach(function (t) { t.stop(); }); });
      var lector;
      if ("BarcodeDetector" in window) { try { var bd = new BarcodeDetector({ formats: ["qr_code"] }); lector = function () { return bd.detect(v).then(function (c) { return c[0] && c[0].rawValue; }); }; } catch (e) {} }
      var lista = lector ? Promise.resolve() : new Promise(function (ok, mal) {
        if (window.jsQR) return ok(); var s = document.createElement("script"); s.src = JSQR_URL; s.onload = ok; s.onerror = mal; document.head.appendChild(s);
      }).then(function () {
        var cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
        lector = function () { if (!v.videoWidth) return Promise.resolve(null); cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0);
          var c = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); return Promise.resolve(c && c.data); };
      });
      lista.then(function () {
        var vivo = true; limpiar.push(function () { vivo = false; });
        (function bucle() { if (!vivo) return; (ocupado ? Promise.resolve(null) : lector()).then(function (t) { if (t) validar(t); }).catch(function () {}).then(function () { setTimeout(bucle, 250); }); })();
      }, function () { $("#pu-msg").textContent = "No se pudo cargar el lector. Escribí el código."; });
    }, function () { $("#pu-msg").textContent = "No hay permiso para la cámara. Escribí el código o habilitala en el navegador."; });
  }

  pintar();
})();
